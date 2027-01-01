import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,ShaderMaterial,Vector3} from 'three'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {squareSurface} from '../src/network/street-rails.js'
import {lines,makeService} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {junctionDistance} from '../src/track/junction-level.js'
import {buildRailMask} from '../src/track/infrastructure/sidetracks-mask.js'
import {railMesh} from '../src/track/infrastructure/sidetracks-mesh.js'
import {buildSection} from '../src/track/track-mesh.js'

const graph=getRailGraph(),size=128
const service=(id,reverse)=>{
  const line=lines.find(l=>l.id===id)
  return new Track(makeService(reverse?line.back:line.stops,id,0,reverse))
}
function toRail(x,z,u,v){
  let best=Infinity
  const near=[-16,16].flatMap(a=>[-16,16].flatMap(b=>graph.ranges(Math.floor((x+a)/size),Math.floor((z+b)/size))||[]))
  for(const {edge,first,last} of near)for(let i=first;i<last;i++){
    if(!(edge.flags&1))continue
    const [a,b]=edge.points[i],dx=edge.points[i+1][0]-a,dz=edge.points[i+1][1]-b,len=Math.hypot(dx,dz)
    if(Math.abs(dx*u+dz*v)/len<.96)continue
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/len**2))
    best=Math.min(best,Math.hypot(x-a-t*dx,z-b-t*dz))
  }
  return best
}

test('line 2 turns at Stachus on both surveyed rails',()=>{
  for(const reverse of [false,true]){
    const track=service('2',reverse),stop=track.route.stops.find(s=>s.id==='k11')
    let count=0,last
    for(let s=stop.pos-170;s<=stop.pos+170;s++){
      const f=track.frame(s)
      if(f.x>4900||!(junctionDistance(f.x,f.z)<4))continue
      for(const o of [f.offset,-f.offset]){
        const x=f.x+(o-f.offset)*f.c,z=f.z+(o-f.offset)*f.b
        assert.ok(toRail(x,z,f.b,-f.c)<.35,`${reverse} ${s-stop.pos}: ${toRail(x,z,f.b,-f.c)}`)
      }
      if(last?.s===s-1)assert.ok(Math.abs(Math.sin(f.a-last.a))<.09,`bend at ${s-stop.pos}`)
      last={s,a:f.a};count++
    }
    assert.ok(count>40,`${count}`)
  }
})

test('the pair opens on the rails of the switches in Pfinztalstraße',()=>{
  for(const reverse of [false,true]){
    const track=service('1',reverse)
    let count=0
    for(let s=0;s<track.route.end;s++){
      const f=track.frame(s)
      // At the western end of Schlossplatz and halfway to Friedrichschule.
      if(!(f.x>5464&&f.x<5520||f.x>5300&&f.x<5345)||f.z<480||f.z>530)continue
      for(const o of [0,-2*f.offset]){
        const d=toRail(f.x+o*f.c,f.z+o*f.b,f.b,-f.c)
        assert.ok(d<.2,`${reverse} ${f.x.toFixed()}: ${d}`)
      }
      count++
    }
    assert.ok(count>80,`${count}`)
  }
})

test('no surveyed rail is left over beside the turning pair',()=>{
  for(const reverse of [false,true]){
    const mask=buildRailMask(service('2',reverse))
    // The two curves the line itself runs on.
    for(const id of [5804,5805,5806,5807,5808,10071,10072,10073,10074,10075]){
      const {points}=graph.edges[id]
      for(let i=1;i<points.length;i++){
        const [a,b]=[points[i-1],points[i]].map(([x,z])=>({x,z}))
        mask(Math.floor((a.x+b.x)/2/size),Math.floor((a.z+b.z)/2/size)).visible(a,b,false,(lo,hi)=>
          assert.fail(`${id} ${reverse} ${lo}-${hi}`),false,graph.edges[id])
      }
    }
  }
})

test('no paving in the junction covers a rail',()=>{
  const material=new ShaderMaterial(),mat={main:material,shared:new Set(),uniforms:{}}
  for(const id of ['1','2']){
    const track=service(id,false),stop=track.route.stops.find(s=>s.id==='k11'),mask=buildRailMask(track)
    // The signs at the points need a browser.
    track.route.branches=[]
    const meshes=[]
    for(const ix of [37,38])for(const iz of [2,3]){
      const mesh=railMesh(graph,graph.ranges(ix,iz)||[],mask(ix,iz),ix,iz,2,material,new Group())
      if(mesh)meshes.push(mesh)
    }
    for(let s=Math.floor((stop.pos-170)/48)*48;s<stop.pos+170;s+=48){
      const root=buildSection(track,s,mat)
      root.updateMatrixWorld(true)
      root.traverse(o=>{if(o.isMesh)meshes.push(o)})
    }
    // The highest surface below the wire has to be a rail wherever one runs.
    const cells=new Map(),step=.5
    for(const mesh of meshes){
      mesh.updateMatrixWorld(true)
      const p=mesh.geometry.attributes.position,index=mesh.geometry.index
      const v=i=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray()
      for(let i=0;i<index.count;i+=3){
        const t=[0,1,2].map(k=>v(index.getX(i+k)))
        const x0=Math.min(...t.map(q=>q[0])),x1=Math.max(...t.map(q=>q[0])),z0=Math.min(...t.map(q=>q[2])),z1=Math.max(...t.map(q=>q[2]))
        if(x1<4815||x0>4910||z1<370||z0>428||Math.max(...t.map(q=>q[1]))>15)continue
        for(let a=Math.floor(x0/step);a<=Math.floor(x1/step);a++)for(let b=Math.floor(z0/step);b<=Math.floor(z1/step);b++){
          const k=a+','+b
          if(!cells.has(k))cells.set(k,[])
          cells.get(k).push(t)
        }
      }
    }
    const top=(x,z)=>{
      let y=-Infinity
      for(const [a,b,c] of cells.get(Math.floor(x/step)+','+Math.floor(z/step))||[]){
        const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])
        if(Math.abs(d)<1e-9)continue
        const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,w=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d
        if(u>=0&&w>=0&&u+w<=1)y=Math.max(y,u*a[1]+w*b[1]+(1-u-w)*c[1])
      }
      return y
    }
    let count=0
    for(const edge of graph.edges){
      if(!(edge.flags&1))continue
      for(let i=1;i<edge.points.length;i++){
        const [x,z]=edge.points[i-1],dx=edge.points[i][0]-x,dz=edge.points[i][1]-z,len=Math.hypot(dx,dz)
        for(let d=.5;d<len;d+=1){
          const u=x+dx*d/len,v=z+dz*d/len
          if(u<4820||u>4905||v<374||v>424||!(junctionDistance(u,v)<.1))continue
          for(const side of [-1,1]){
            // The drawn rail may lie a little beside the surveyed one.
            const across=[]
            for(let o=.4;o<=1.1;o+=.02)across.push(top(u-side*o*dz/len,v+side*o*dx/len))
            const bed=across.toSorted((a,b)=>a-b)[Math.floor(across.length*.2)]
            assert.ok(Math.max(...across)-bed>.01,`line ${id}: no rail at ${u.toFixed(1)},${v.toFixed(1)}`)
            count++
          }
        }
      }
    }
    assert.ok(count>300,`${count}`)
  }
})

test('the street at Friedrichschule is paved with setts up to the houses',()=>{
  for(const [x,z] of [[5130,480],[5146,485],[5165,491]])assert.equal(squareSurface(x,z),'sett')
})

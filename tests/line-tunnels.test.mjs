import test from 'node:test'
import assert from 'node:assert/strict'
import { Group,MeshBasicMaterial,Raycaster,ShaderMaterial,Vector2,Vector3 } from 'three'
import { Track,lines,route } from '../src/simulation/simulation.js'
import { tunnels,projection } from '../src/world/tunnels/line-tunnels-path.js'
import { tunnelEnvelope,tunnelGrade,lineTunnelRoadHeight } from '../src/world/tunnels/line-tunnels-grade.js'
import { reliefDrop,reliefTile,roadDrop } from '../src/world/terrain/relief.js'
import { drape } from '../src/world/terrain/relief-mesh.js'
import { Batch } from '../src/rendering/geometry.js'
import { fitRoadProfile } from '../src/world/roads/roads-portals.js'
import { elevationNear,weinwegUnderpass } from '../src/track/gradients.js'
import { buildLineTunnels,lineTunnelAt,lineTunnel,lineTunnelDepth,lineTunnelMouth,
  suppressTunnelFootprint } from '../src/world/tunnels/line-tunnels.js'

const label=t=>t.name||t.underpass
const along=t=>({frame:s=>({...t.frame(s),y:11.5})})

test('The Wörth paths clear the roof and the open cutting without moving their surveyed centre lines',()=>{
  const tube=tunnels.find(t=>t.underpass==='Wörth')
  const ix=-56,iz=-31
  const drop=(x,z)=>reliefDrop(ix*192+x,iz*192+z)
  function pathOnDeck(points,width){
    const path=[],b=new Batch()
    for(const [x,z]of points){
      const end=new Vector2(x-ix*192,z-iz*192)
      const p=path.at(-1)
      if(p){
        const n=Math.ceil(p.distanceTo(end)/2.15)
        for(let i=1;i<n;i++)path.push(p.clone().lerp(end,i/n))
      }
      path.push(end)
    }
    for(const p of path)p.drop=drop(p.x,p.y)
    const before=path.map(p=>p.toArray())
    fitRoadProfile({ix,iz,b,drop},path,36,width,0,false)
    assert.deepEqual(path.map(p=>p.toArray()),before)
    assert(b.p.length&&b.p.every(Number.isFinite))
    for(const p of path){
      const x=ix*192+p.x,z=iz*192+p.y
      const q=projection(tube,x,z)
      if(q.depth>=0&&Math.abs(q.cross)<tube.half-.02)
        assert(11.323-p.drop>11.5+tunnelGrade(tube)(q.s)+tube.height+.47)
    }
    return path
  }
  const over=pathOnDeck([[-10752,-5901.125],[-10731.4375,-5886.4375],[-10682.1875,-5854.5]],2.6)
  const stairs=pathOnDeck([[-10695.4375,-5873.1875],[-10699,-5873.125],[-10702.375,-5867.6875]],1.6)
  const beside=pathOnDeck([[-10749.375,-5760],[-10722,-5800.1875],[-10699.25,-5838.4375],
    [-10692.875,-5848.25],[-10691.6875,-5851],[-10692,-5853.75],[-10693.75,-5856.3125],
    [-10701.3125,-5861.875],[-10702.375,-5867.6875]],2.6)
  assert(over.some(p=>p.fixedDrop))
  assert.equal(stairs[0].drop,drop(stairs[0].x,stairs[0].y))
  assert(Math.abs(stairs.at(-1).drop-beside.at(-1).drop)<.015)
  assert(beside.some(p=>p.edgeLimit<.55))
})

test('Both mouths, approaches and the mapped underground tracks are aligned',()=>{
  assert.equal(tunnels.filter(t=>t.name).length,19)
  assert.equal(tunnels.filter(t=>t.ref==='4240').length,10)
  assert.deepEqual(tunnels.filter(t=>t.underpass).map(label),['Franz-Lust-Straße','Ubstadt','Weinweg','Wörth','Linkenheimer Landstraße'])
  const ways=tunnels.flatMap(t=>t.ways)
  assert.equal(new Set(ways).size,ways.length)
  for(const tube of tunnels){
    const track=along(tube),name=label(tube),m=tube.length/2
    for(const delta of [-25,-5,0,9,16]){
      for(const s of [delta,tube.length-delta]){
        assert(Math.abs(lineTunnelDepth(track,s)-delta)<.02,name)
        const q=lineTunnelMouth(track,s)
        assert(q&&Math.abs(q.distance-Math.abs(delta))<.02,name)
        const p=tube.frame(s<m?-2:tube.length+2)
        assert((p.x-q.x)*q.nx+(p.z-q.z)*q.nz>1.99,name)
      }
    }
    assert.equal(lineTunnel(track,-6),0,name)
    assert.equal(lineTunnel(track,m),1,name)
    const f=tube.frame(m)
    assert(!lineTunnel({frame:()=>({...f,y:0})},m),name)
    assert(!lineTunnel({frame:()=>({...f,y:67,level:0})},m),name)
    assert(lineTunnel({frame:()=>({...f,y:-4,level:11.5})},m),name)
    assert(!lineTunnel({frame:()=>({...f,b:-f.c,c:f.b,y:11.5})},m),name)
    for(const rail of tube.rails)for(let i=1;i<20;i++)assert(lineTunnelAt(...rail.sample(i/20)),name)
    for(const p of tube.siding||[])assert(tube.half-Math.abs(projection(tube,...p).cross)>2.1,name)
    const ix=Math.floor(f.x/192),iz=Math.floor(f.z/192)
    const x=f.x-ix*192,z=f.z-iz*192
    assert(suppressTunnelFootprint(ix,iz,[x-9,z-2,x+9,z-2,x+9,z+2,x-9,z+2]),name)
  }
})

test('Weinweg tram underpass clears the road with open, graded approaches',()=>{
  const tube=tunnels.find(t=>t.underpass==='Weinweg')
  assert(tube)
  const mat=new ShaderMaterial({uniforms:{uCover:{value:null}}})
  const meshes=new Map()
  function ground(x,z){
    const ix=Math.floor(x/192),iz=Math.floor(z/192),key=ix+','+iz
    if(!meshes.has(key)){
      const group=new Group()
      group.position.set(ix*192,11.3,iz*192)
      const result=drape({idx:[],p:[],attr:[]},reliefTile(ix,iz),mat,group)
      meshes.set(key,result.mesh)
    }
    const i=Math.round((x-ix*192)/2),j=Math.round((z-iz*192)/2)
    return 11.3+meshes.get(key).geometry.attributes.position.getY(j*97+i)
  }
  for(const key of ['1','S4'])for(const reverse of [false,true]){
    const service=route(lines.findIndex(line=>line.id===key),reverse)
    const index=service.ids.findIndex((id,i)=>id==='k7'&&service.ids[i+1]==='k9'||id==='k9'&&service.ids[i+1]==='k7')
    assert(index>=0,key)
    const track=new Track(service),a=service.stops[index].pos,b=service.stops[index+1].pos
    let inside=0,approaches=0
    for(let s=a+20;s<b-20;s+=2){
      const f=track.frame(s),p=projection(tube,f.x,f.z)
      assert(Math.abs(track.grade(s))<.055,`${key} gradient at ${s}`)
      if(p.depth>5){
        assert(lineTunnelDepth(track,s)>0)
        assert(lineTunnelRoadHeight(f.x,f.z)>f.y+tube.height+.4)
        inside++
      }else if(p.depth< -20&&p.depth> -140&&Math.abs(p.cross)<4){
        assert(ground(f.x,f.z)<f.y+.05,`${key} blocked approach at ${s}`)
        approaches++
      }
    }
    assert(inside>20&&approaches>40,key)
  }
  for(const [x,z] of [[2867.16,-182.11],[2855.02,-185.68]]){
    const q=projection(tube,x,z)
    assert(11.323-roadDrop(x,z)>11.5+tunnelGrade(tube)(q.s)+tube.height+.4)
  }
  for(const mesh of meshes.values())mesh.geometry.dispose()
  mat.dispose()
})

test('Weinweg ramp walls enclose both sides from the portals to the surface',()=>{
  const tube=tunnels.find(t=>t.underpass==='Weinweg')
  const main=new MeshBasicMaterial(),group=buildLineTunnels({main,shared:new Set([main]),uniforms:{}})
  group.userData.update({track:along(tube),s:tube.length/2})
  group.updateMatrixWorld(true)
  const walls=group.getObjectByName('Weinweg ramp walls')
  assert(walls)
  const ray=new Raycaster()
  for(const [mouth,dir] of [[0,-1],[tube.length,1]]){
    let checked=0
    for(let distance=2;distance<weinwegUnderpass.approach-15;distance+=8){
      const f=tube.frame(mouth+dir*distance)
      const rail=11.5+elevationNear(f.x,f.z,f.b,-f.c,9,NaN)
      for(const side of [-1,1]){
        const x=f.x+side*(tube.half+.14)*f.c,z=f.z+side*(tube.half+.14)*f.b
        const ground=11.3-reliefDrop(x,z)
        if(ground<=rail+.15)continue
        ray.set(new Vector3(f.x,(rail+ground)*.5,f.z),new Vector3(side*f.c,0,side*f.b))
        const hit=ray.intersectObject(walls)[0]
        assert(hit&&hit.distance>tube.half-.2&&hit.distance<tube.half+.4,
          `missing wall at ${mouth}, ${distance} m, side ${side}`)
        checked++
      }
    }
    assert(checked>20,'both sides of the cutting must be checked')
  }
  const positions=walls.geometry.attributes.position
  for(const [mouth,dir] of [[0,-1],[tube.length,1]]){
    const f=tube.frame(mouth+dir*weinwegUnderpass.approach)
    let nearest=Infinity
    for(let i=0;i<positions.count;i++){
      const p=new Vector3().fromBufferAttribute(positions,i).applyMatrix4(walls.matrixWorld)
      nearest=Math.min(nearest,Math.abs((p.x-f.x)*f.b-(p.z-f.z)*f.c))
    }
    assert(nearest<.03,'wall must reach the end of the ramp')
  }
  group.userData.update({track:{frame:()=>({x:0,z:0})},s:0})
  main.dispose()
})

test('The Weinweg shared path stays above the tunnel on both sides of the tile seam',()=>{
  const tube=tunnels.find(t=>t.underpass==='Weinweg')
  const a=new Vector2(2829.609,-183.006),b=new Vector2(2834.100,-197.859)
  const seam=(a.y+192)/(a.y-b.y)
  for(const [iz,from,to] of [[-1,0,seam],[-2,seam,1]]){
    const ix=14,drop=(x,z)=>reliefDrop(ix*192+x,iz*192+z)
    const path=Array.from({length:21},(_,i)=>{
      const p=a.clone().lerp(b,from+(to-from)*i/20)
      p.x-=ix*192;p.y-=iz*192;p.drop=drop(p.x,p.y)
      return p
    })
    fitRoadProfile({ix,iz,b:new Batch(),drop},path,36,2.6,0,false)
    assert(path.some(p=>p.fixedDrop))
    for(const p of path){
      const q=projection(tube,ix*192+p.x,iz*192+p.y)
      if(q.depth>=0&&Math.abs(q.cross)<tube.half-.02)
        assert(11.323-p.drop>11.5+tunnelGrade(tube)(q.s)+tube.height+.47)
    }
  }
})

test('Service variants travel through every bore in both directions with room for the exterior camera',()=>{
  const seen=new Map(tunnels.map(t=>[t,new Set()]))
  for(let n=0;n<lines.length;n++)for(const back of [false,true]){
    const service=route(n,back)
    for(const first of new Set([0,...service.stops.filter(s=>s.turnback).map(s=>s.index)])){
      const track=new Track(service,undefined,undefined,first)
      const lo=service.stops[track.low].pos,hi=service.stops[track.high].pos
      for(let s=lo;s<hi;s+=12){
        if(lineTunnelDepth(track,s)<0)continue
        while(s>lo&&lineTunnelDepth(track,s-1)>=0)s--
        const a=s,p=track.frame(a)
        const tube=tunnels.find(t=>projection(t,p.x,p.z).distance<t.half)
        assert(tube,service.id+' '+a)
        const name=label(tube)
        seen.get(tube).add(projection(tube,p.x,p.z).s<tube.length/2)
        while(s<=hi&&lineTunnelDepth(track,s)>=0){
          const f=track.frame(s++)
          const {s:chain,cross}=projection(tube,f.x,f.z)
          assert(tube.half-Math.abs(cross)>2.25,name+' '+s)
          const rail=11.5+tunnelGrade(tube)(chain,cross)
          assert(Math.abs(f.y-rail)<.045,name+' rail height at '+chain)
        }
        // The inside and outside rails have different lengths around bends.
        assert(Math.abs(s-a-tube.length)<1+tube.length*.015,name)
      }
    }
  }
  for(const [t,dirs]of seen)assert.equal(dirs.size,2,label(t))
})

test('Streamed linings, portals and vegetation release their local geometry on departure',()=>{
  const main=new ShaderMaterial(),shared=new Set([main])
  const group=buildLineTunnels({main,shared,uniforms:{}})
  for(const tube of tunnels){
    const name=label(tube),sim={track:along(tube),s:tube.length/2}
    group.userData.update(sim)
    const root=group.getObjectByName(name)
    assert(root?.getObjectByName('Portal A')&&root?.getObjectByName('Portal B'),name)
    const grade=tunnelGrade(tube)
    for(const [end,s]of [['A',0],['B',tube.length]]){
      const portal=root.getObjectByName('Portal '+end)
      assert(Math.abs(root.position.y+portal.position.y-11.5-grade(s))<.001,name)
    }
    const lining=root.getObjectByName('Lining')
    assert(lining,name)
    // Three underpasses continue the plain concrete of their ramp walls.
    const plain=lining.material===main
    assert.equal(plain,['Weinweg','Franz-Lust-Straße','Linkenheimer Landstraße'].includes(tube.underpass),name)
    const h=plain?lining.geometry.attributes.position.array.filter((_,i)=>i%3===1):
      lining.geometry.attributes.boreHeight.array
    const rise=plain?tube.frames.flatMap(f=>[-tube.half,tube.half].map(x=>grade(f.s,x)-grade(0))):[0]
    assert(Math.max(...h)<tube.height+Math.max(...rise)+.02&&Math.min(...h)>Math.min(...rise)-.35,name)
    group.userData.update(sim)
    assert.equal(group.getObjectByName(name),root)
    let active=0
    root.traverse(node=>{
      const g=node.geometry
      if(!g)return
      for(const attribute of Object.values(g.attributes)){
        assert.equal(attribute.count,g.attributes.position.count,name)
        assert(attribute.array.every(Number.isFinite),name)
      }
      if(g.index)assert(g.index.array.every(i=>i<g.attributes.position.count),name)
      active++
      g.addEventListener('dispose',()=>active--)
    })
    assert(active>0)
    group.userData.update({track:{frame:()=>({x:0,z:0})},s:0})
    assert.equal(active,0,name)
    assert.equal(group.children.length,0,name)
  }
})

test('Terrain triangles leave the bore open without removing high ground above it',()=>{
  const mat=new ShaderMaterial({uniforms:{uCover:{value:null}}})
  const tiles=new Map()
  function faceAt(x,z){
    const ix=Math.floor(x/192),iz=Math.floor(z/192)
    const key=ix*65536+iz
    let remaining=tiles.get(key)
    if(!remaining){
      const grid=reliefTile(ix,iz),group=new Group()
      assert(grid,'Missing terrain '+ix+' '+iz)
      group.position.set(ix*192,11.3,iz*192)
      const {mesh}=drape({idx:[],p:[],attr:[]},grid,mat,group)
      const index=mesh.geometry.index.array
      remaining=new Uint8Array(2*97*96)
      for(let j=0;j<index.length;j+=3){
        const k=index[j+1]-97
        remaining[2*k+index[j]-k]=1
      }
      tiles.set(key,remaining)
      mesh.geometry.dispose()
    }
    const a=(x-ix*192)*.5,b=(z-iz*192)*.5,i=Math.floor(a),j=Math.floor(b)
    return remaining[2*(97*j+i)+(a-i+b-j>1?1:0)]
  }
  let clear=0,preserved=0
  for(const tube of tunnels){
    const grade=tunnelGrade(tube)
    for(let s=.35;s<tube.length;s+=1.17){
      const f=tube.frame(s)
      const road=lineTunnelRoadHeight(f.x,f.z)
      assert(road>11.5+grade(s)+tube.height+.4,label(tube))
      for(const d of [0,1.43,-1.43,tube.half-.27,.27-tube.half]){
        const x=f.x+d*f.c,z=f.z+d*f.b
        const height=-.2-reliefDrop(x,z)-grade(s,d)
        const present=faceAt(x,z)
        if(height>-.1&&height<tube.height){
          assert.equal(present,0,label(tube)+' obstructed at '+s)
          clear++
        }else if(height>tube.height+12){
          assert.equal(present,1,label(tube)+' missing ground at '+s)
          preserved++
        }
      }
    }
    const f=tube.frame(-2)
    assert.equal(lineTunnelRoadHeight(f.x,f.z,3),-Infinity,label(tube))
  }
  assert(clear>100&&preserved>1000)
  mat.dispose()
})

test('Portal lighting follows curved rails while leaving the surface above the tunnel in daylight',()=>{
  for(const tube of tunnels){
    const {x,z,dx,dz,step,profile}=tunnelEnvelope(tube),grade=tunnelGrade(tube)
    assert.equal(profile.length,17*4)
    assert(profile.every(Number.isFinite))
    for(let s=0;s<tube.length;s+=.9){
      const f=tube.frame(s)
      for(const d of [0,tube.half,-tube.half]){
        const px=f.x+d*f.c-x,pz=f.z+d*f.b-z
        const t=Math.max(0,Math.min(16,(px*dx+pz*dz)*step))
        const i=Math.min(15,Math.floor(t))
        const at=k=>profile[i*4+k]*(1-t+i)+profile[i*4+k+4]*(t-i)
        const level=11.5+grade(s,d)
        assert(Math.abs(pz*dx-px*dz-at(0))<at(2)+.03,label(tube))
        assert(level-.22>at(3),label(tube))
        assert(Math.abs(level+tube.height-at(1))<.17,label(tube))
      }
    }
  }
})

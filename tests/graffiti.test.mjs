import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { tunnels } from '../src/world/tunnels/line-tunnels-path.js'
import { sheets } from '../src/world/tunnels/graffiti.js'
import { lineTunnelModel } from '../src/world/tunnels/line-tunnels-model.js'

// Record the lettering without painting anything.
function drawing(words){
  const context=new Proxy({},{
    get:(o,k)=>k in o?o[k]:(...args)=>{
      if(k==='fillText')words.push(args[0])
      return k==='measureText'?{width:120}:{addColorStop(){}}
    },
    set:(o,k,v)=>{o[k]=v;return true}
  })
  return {createElement:()=>({getContext:()=>context})}
}

test('Each tram underpass has its own graffiti flat on the ramp and tunnel walls, readable from the tracks',()=>{
  const main=new MeshBasicMaterial({side:DoubleSide}),seen=new Set()
  const mat={main,uniforms:{},mural:map=>new MeshBasicMaterial({map,side:DoubleSide})}
  const before=globalThis.document
  try{
    for(const site of ['Weinweg','Franz-Lust-Straße','Linkenheimer Landstraße']){
      const words=[]
      globalThis.document=drawing(words)
      const tube=tunnels.find(t=>t.underpass===site),root=lineTunnelModel(tube,mat)
      root.updateMatrixWorld(true)
      assert(words.length>10&&!seen.has(words.join('')),site)
      seen.add(words.join(''))
      const paint=root.getObjectByName('Graffiti')
      const walls=[root.getObjectByName(site==='Weinweg'?'Weinweg ramp walls':'Cutting walls'),root.getObjectByName('Lining')]
      const p=paint.geometry.attributes.position,uv=paint.geometry.attributes.uv
      const pieces=new Set(),at=i=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(root.matrixWorld)
      for(let i=0;i<p.count;i+=4){
        const [a,b,c,d]=[0,1,2,3].map(k=>at(i+k))
        const middle=a.clone().add(b).add(c).add(d).multiplyScalar(.25)
        // From left to right as seen by the reader, whose back is to the track.
        const right=b.clone().sub(a).multiplyScalar(Math.sign(uv.getX(i+1)-uv.getX(i))).normalize()
        const ahead=new Vector3(0,1,0).cross(right).normalize()
        const ray=new Raycaster(middle.clone().addScaledVector(ahead,-2),ahead)
        const wall=ray.intersectObjects(walls)[0],[hit]=ray.intersectObject(paint)
        assert(wall&&hit&&hit.distance<wall.distance&&wall.distance-hit.distance<.06,`${site} ${i}`)
        for(const q of [a,b,c,d]){
          const edge=new Raycaster(q.clone().lerp(middle,.02).addScaledVector(ahead,-1),ahead)
          assert(edge.intersectObjects(walls).length,`${site}: paint above the wall`)
        }
        pieces.add(Math.floor((uv.getX(i)+uv.getX(i+1)))+'/'+Math.floor((uv.getY(i)+uv.getY(i+2))*3))
      }
      assert.equal(pieces.size,sheets[site].pieces.length,site)
    }
  }finally{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { tunnels } from '../src/world/tunnels/line-tunnels-path.js'
import { sheets,wear } from '../src/world/tunnels/graffiti.js'
import { lineTunnelModel } from '../src/world/tunnels/line-tunnels-model.js'

// Accept all drawing calls without painting anything.
function drawing(){
  const context=new Proxy({},{
    get:(o,k)=>k in o?o[k]:(...args)=>{
      for(const v of args.flat())assert(typeof v!=='number'||Number.isFinite(v),String(k))
      return {addColorStop(){}}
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
      const names=sheets[site].pieces.map(p=>p[0])
      globalThis.document=drawing()
      const tube=tunnels.find(t=>t.underpass===site),root=lineTunnelModel(tube,mat)
      root.updateMatrixWorld(true)
      const paint=root.getObjectByName('Graffiti')
      assert(paint.children.every(q=>!q.visible))
      let steps=1
      while(!root.userData.paint())steps++
      assert(steps>40&&paint.children.every(q=>q.visible),'the paint is drawn in short steps')
      for(const name of names){assert(!seen.has(name),name);seen.add(name)}
      const ages=names.map((_,i)=>wear(site,i))
      assert(new Set(ages).size>=names.length/2&&Math.min(...ages)<.2&&Math.max(...ages)>.85,site)
      assert.equal(paint.children.length,names.length,site)
      const walls=[root.getObjectByName(site==='Weinweg'?'Weinweg ramp walls':'Cutting walls'),root.getObjectByName('Lining')]
      for(const piece of paint.children){
        const p=piece.geometry.attributes.position,uv=piece.geometry.attributes.uv
        const at=i=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(root.matrixWorld)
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
        }
      }
    }
  }finally{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  }
})

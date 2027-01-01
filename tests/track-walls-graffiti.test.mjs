import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,MeshBasicMaterial,Raycaster,Vector3 } from 'three'
import { railSegments } from '../src/network/rail-segments.js'
import { mappedPlatforms } from '../src/stations/tram/station-data.js'
import { friedrichstalWallModel,trackWallModel } from '../src/world/track-walls.js'
import { Details } from '../src/world/scenery-atlas.js'
import { sheets } from '../src/world/tunnels/graffiti.js'

const rails=railSegments()
const places=[
  ['Hagsfeld',trackWallModel,[['k3301','Hagsfeld Jenaer Straße'],['k233','Hagsfeld Geroldsäcker'],['k3102','Hagsfeld Bahnhof']]],
  ['Friedrichstal',friedrichstalWallModel,[['08215:32704','Friedrichstal St-Riquier-Platz'],['08215:32743','Friedrichstal Mitte'],['08215:33079','Friedrichstal Nord']]]
]
// The leaves need the shaders of the game.
Details.prototype.finish=()=>{}
for(const [place,build,sites]of places)test(`The walls at the three stops in ${place} carry their own pieces, readable from the platform`,()=>{
  const main=new MeshBasicMaterial({side:DoubleSide})
  const mat={main,glazing:main,mural:map=>new MeshBasicMaterial({map,side:DoubleSide})}
  // Accept all drawing calls without painting anything.
  const context=new Proxy({},{
    get:(o,k)=>k in o?o[k]:(...args)=>{
      for(const v of args.flat())assert(typeof v!=='number'||Number.isFinite(v),String(k))
      return {addColorStop(){}}
    },
    set:(o,k,v)=>{o[k]=v;return true}
  })
  const before=globalThis.document
  try{
    globalThis.document={createElement:()=>({getContext:()=>context})}
    const root=build(mat)
    root.updateMatrixWorld(true)
    const paint=root.getObjectByName('Graffiti'),walls=root.children.filter(q=>q!==paint)
    while(!root.userData.paint());
    assert(paint.children.every(q=>q.visible))
    assert.equal(paint.children.length,sites.reduce((n,[,site])=>n+sheets[site].pieces.length,0))
    let index=0
    for(const [stop,site]of sites)for(const [name]of sheets[site].pieces){
      const {position:p,uv}=paint.children[index++].geometry.attributes
      const at=i=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(root.matrixWorld)
      for(let i=0;i<p.count;i+=4){
        const [a,b,c,d]=[0,1,2,3].map(k=>at(i+k)),middle=a.clone().add(b).add(c).add(d).multiplyScalar(.25)
        assert(mappedPlatforms[stop].some(([x,z,,l])=>Math.hypot(middle.x-x,middle.z-z)<l/2+(site==='Friedrichstal Nord'?48:8)),name)
        const right=b.clone().sub(a).multiplyScalar(Math.sign(uv.getX(i+1)-uv.getX(i))).normalize()
        const ahead=new Vector3(0,1,0).cross(right).normalize()
        // The reader stands on the side of the tram.
        if(place==='Hagsfeld')assert(ahead.x>.8,name)
        else if(site!=='Friedrichstal Nord')assert(ahead.x<-.8,name)
        else assert(rails.near(middle.x,middle.z).some(q=>{
          const u=q.x-middle.x,v=q.z-middle.z,t=Math.max(0,Math.min(q.len,-u*q.dx-v*q.dz))
          const d=[u+t*q.dx,v+t*q.dz]
          return Math.hypot(...d)<6&&d[0]*ahead.x+d[1]*ahead.z<-1.5
        }),name)
        for(const q of [a,b,c,d].map(v=>v.lerp(middle,.13))){
          const hit=new Raycaster(q.clone().addScaledVector(ahead,-.5),ahead).intersectObjects(walls)[0]
          assert(hit&&hit.distance>.44&&hit.distance<.56,`${site} ${name}: ${hit?.distance}`)
        }
      }
    }
  }finally{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  }
})

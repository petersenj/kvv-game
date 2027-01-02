import {S} from '../../rendering/geometry.js'
import {elevationNear} from '../../track/gradients.js'
import {getRailGraph} from '../../network/sidetracks-graph.js'
import {slantedCrossings,slantedCrossingAt} from '../../network/slanted-crossings.js'
import {roadDrop} from '../terrain/relief.js'
import {crossingShare} from '../terrain/slanted-ground.js'
import {streetAsphalt} from './road-colors.js'

const size=192,gauge=.755
// Above 11.3 m: paving beside rails, and the road, as in gradients.js. Just
// above the paving of track that lies in asphalt on both sides of the road.
const paving=.249,road=.034
const tracks=(x,z,d)=>getRailGraph().nearby(x,z,d).filter(e=>e.flags&1)

// Just above the road, which rises to the rails here (slanted-ground.js).
function height(x,z){
  const ground=road+.01-roadDrop(x,z),share=crossingShare(x,z,.3)
  return share?ground+(paving+elevationNear(x,z)-ground)*share:ground
}

// The paving of a road across its tracks. It ends along the edges of the
// road, whatever the angle between the two.
export function slantedCrossingSurfaces({b,ix,iz}){
  const x0=ix*size,z0=iz*size
  const mine=(x,z)=>Math.floor(x/size)===ix&&Math.floor(z/size)===iz
  for(const {half,points,box} of slantedCrossings){
    if(box[1]<x0||box[0]>x0+size||box[3]<z0||box[2]>z0+size)continue
    const columns=Math.ceil(half*2/.6)
    const rows=points.map(([x,z],i)=>{
      const [a,c]=[points[Math.max(0,i-1)],points[Math.min(points.length-1,i+1)]]
      const l=Math.hypot(c[0]-a[0],c[1]-a[1]),nx=-(c[1]-a[1])/l,nz=(c[0]-a[0])/l
      return Array.from({length:columns+1},(_,j)=>{
        const o=half*(2*j/columns-1),u=x+o*nx,v=z+o*nz
        return [u-x0,height(u,v),v-z0]
      })
    })
    const low=p=>[p[0],p[1]-.24,p[2]]
    for(let i=1;i<rows.length;i++){
      const [p,q]=[rows[i-1],rows[i]],[x,z]=points[i]
      if(!mine(x,z))continue
      for(let j=1;j<=columns;j++)b.quad(p[j-1],p[j],q[j],q[j-1],streetAsphalt,S.asphalt)
      // The edge above the ballast.
      b.quad(p[0],q[0],low(q[0]),low(p[0]),streetAsphalt,S.asphalt)
      b.quad(q[columns],p[columns],low(p[columns]),low(q[columns]),streetAsphalt,S.asphalt)
    }
    // The dark flangeway along each rail, as in other paved track.
    const [x,z]=points[points.length>>1]
    for(const edge of tracks(x,z,points.length/2+half)){
      const n=Math.ceil(edge.length)
      for(const side of [-gauge,gauge]){
        let last
        for(let i=0,k=1;i<=n;i++){
          const s=edge.length*i/n
          while(k<edge.chain.length-1&&edge.chain[k]<s)k++
          const [u,v]=edge.points[k-1],[w,y]=edge.points[k],l=edge.chain[k]-edge.chain[k-1],t=(s-edge.chain[k-1])/l
          const nx=-(y-v)/l,nz=(w-u)/l,px=u+t*(w-u)+side*nx,pz=v+t*(y-v)+side*nz
          const on=slantedCrossingAt(px,pz)
          const at=o=>[px+o*nx-x0,height(px,pz)+.005,pz+o*nz-z0]
          const now=on&&[at(-.104),at(.104)]
          if(last&&now&&mine(px,pz))b.quad(last[0],last[1],now[1],now[0],0x302e2b,S.rubber)
          last=now
        }
      }
    }
  }
}

import data from '../data/slanted-crossings.json' with {type:'json'}

// Level crossings where the road meets the track at an angle. Each has the
// middle line of the road with a point per metre and half its width, from
// scripts/build-slanted-crossings.mjs. src/world/roads/slanted-crossings.js
// draws the paving, so the rails keep their open track below it.
const PAVED=8192
// Square paving is left out this far beside the road and beyond its ends.
const margin=4
// Metres at either end in which the height returns to that of the road.
const fade=12
export const slantedCrossings=data.map(({name,half,line})=>{
  const points=Array.from({length:line.length/2},(_,i)=>[line[2*i]/100,line[2*i+1]/100])
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),r=half/100+margin
  return {name,half:half/100,points,box:[Math.min(...xs)-r,Math.max(...xs)+r,Math.min(...zs)-r,Math.max(...zs)+r]}
})

// How far the road has risen to the rails here as far as its length goes, from
// 0 at either end to 1, or undefined more than `beside` metres off the road.
export function crossingRise(x,z,beside=0){
  for(const {half,points,box:[a,b,c,d]} of slantedCrossings){
    if(x<a||x>b||z<c||z>d)continue
    let best=half+beside,rise
    for(let i=1;i<points.length;i++){
      const [u,v]=points[i-1],dx=points[i][0]-u,dz=points[i][1]-v
      const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)))
      const away=Math.hypot(x-u-t*dx,z-v-t*dz)
      if(away<=best){best=away;rise=Math.min(i-1+t,points.length-1-(i-1+t),fade)/fade}
    }
    if(rise!==undefined)return rise
  }
}
export const slantedCrossingAt=(x,z,beside)=>crossingRise(x,z,beside)!==undefined
export const slantedSurface=(x,z,flags)=>flags&PAVED&&slantedCrossingAt(x,z,margin)?flags&~PAVED:flags

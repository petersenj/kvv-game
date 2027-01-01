// The alignment smoother cuts tight corners by up to 1.5 m. On the turns off
// Karlstraße that moves the rails out of the straight ahead of the points and
// into the platform beside them. [x, z, reach] of the two junctions.
const junctions=[[-266,-228,44],[-300,103,44]]
const fade=16,margin=80,rounds=4

function box(data,radius){
  const n=data.length,out=new Float64Array(n),at=i=>data[Math.max(0,Math.min(n-1,i))]
  let sum=0
  for(let i=-radius;i<radius;i++)sum+=at(i)
  for(let i=0;i<n;i++){
    sum+=at(i+radius)
    out[i]=sum/(2*radius+1)
    sum-=at(i-radius)
  }
  return out
}
// The same three passes as in alignment.js.
const smooth=data=>box(box(box(data,10),8),5)

// Only services that turn here need it. Straight through, the smoother
// already keeps to the surveyed rails.
function turns(x,z,from,to){
  const a=Math.atan2(x[from+8]-x[from],z[from]-z[from+8]),b=Math.atan2(x[to]-x[to-8],z[to-8]-z[to])
  return Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))>.6
}

export function fitCityTurns(x,z){
  for(const [cx,cz,reach] of junctions){
    const near=i=>Math.hypot(x[i]-cx,z[i]-cz)<reach
    for(let i=0;i<x.length;i++){
      if(!near(i))continue
      const from=i
      while(i<x.length&&near(i))i++
      const to=i-1
      if(from<margin||to+margin>=x.length||to-from<24||!turns(x,z,from,to))continue
      // Raise the input until its smoothed copy matches the survey.
      for(const path of [x,z]){
        const start=from-margin,raw=path.slice(start,to+margin+1),lifted=raw.slice()
        for(let round=0;round<rounds;round++){
          const soft=smooth(lifted)
          for(let k=from;k<=to;k++){
            const t=Math.min(1,(k-from)/fade,(to-k)/fade)
            lifted[k-start]+=(raw[k-start]-soft[k-start])*t*t*(3-2*t)
          }
        }
        path.set(lifted.subarray(margin,margin+to-from+1),from)
      }
    }
  }
}

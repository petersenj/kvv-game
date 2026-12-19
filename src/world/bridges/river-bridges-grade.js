import { elevationNear } from '../../track/gradients.js'

const grades=new WeakMap()

// Sample the profile once per structure. A projection onto its centreline
// keeps each cross girder level, even when the terrain drops away on one
// side. Rail elevations are relative to the 11.50 m city track datum.
export function profileAlong(path,start,end,sample){
  const n=Math.ceil((end-start)/2)
  const values=Float64Array.from({length:n+1},(_,i)=>sample(path.frame(start+i*(end-start)/n)))
  function at(s){
    const t=Math.max(0,Math.min(n,(s-start)*n/(end-start)))
    const i=Math.min(n-1,Math.floor(t))
    return values[i]+(values[i+1]-values[i])*(t-i)
  }
  return {at,height:(x,z)=>at(path.project(x,z).s)}
}

// Intersect the actual surveyed tracks with each deck cross-section. An
// OSM way can stop at an intermediate platform, turnout or abutment, so
// measuring every way at the same percentage of its length would mix
// stations up to a hundred metres apart at Bannwaldallee.
function railMean(axes,f){
  let count=0,total=0
  for(const axis of axes){
    for(let i=1;i<axis.length;i++){
      const [x,z]=axis[i-1],[u,v]=axis[i]
      const dx=u-x,dz=v-z
      const length=Math.hypot(dx,dz),dot=dx*f.b-dz*f.c
      if(length<.01||Math.abs(dot)<.63*length)continue
      const t=((f.x-x)*f.b-(f.z-z)*f.c)/dot
      if(t<0||t>1)continue
      const h=elevationNear(x+t*dx,z+t*dz,dx/length,dz/length,9,NaN)
      if(Number.isFinite(h)){total+=h;count++}
      break
    }
  }
  return count?total/count:elevationNear(f.x,f.z,f.b,-f.c)
}

export function bridgeGrade(span){
  let grade=grades.get(span.axis)
  if(!grade){
    grade=profileAlong(span,0,span.length,f=>railMean(span.axes,f))
    grades.set(span.axis,grade)
  }
  return grade
}

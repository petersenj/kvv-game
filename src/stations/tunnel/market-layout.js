// Marktplatz. Projected reference axes fitted to the six OSM rails
// 1012233324, 1012233329, 304548197/8 and 258768292/3. All three paths
// meet at fixed portals. Render geometry and running curves use exactly
// these same samples, regardless of which route the points are set for.
/** @import {Leg, Service, Track} from '../../types.js' */
/** @type {Record<string, [number, number, number, number]>} */
const arms={
  ka:[313.17,-699.97,4.61,53],
  py:[395.91,-607.30,-89.43,53],
  kr:[883.75,-659.35,-176.02,435]
}
/** @param {string | undefined} id */
export const marketArm=id=>id!==undefined&&Object.hasOwn(arms,id)
/** @param {string} id */
export const gateDistance=id=>arms[id][3]
/**
 * @param {string} id
 * @param {number} along
 */
export function armPoint(id,along,across=0){
  const [x,z,a]=arms[id],theta=a*Math.PI/180
  const dx=Math.cos(theta),dz=Math.sin(theta)
  return [x+along*dx-across*dz,z+along*dz+across*dx]
}
/**
 * @param {string} a
 * @param {string} b
 * @param {number} u
 * @param {number} v
 * @returns {Pick<Leg, 'points' | 'metres'> & {a: string, b: string}}
 */
function bezier(a,b,u,v){
  const p=armPoint(a,gateDistance(a)),r=armPoint(a,gateDistance(a)+u)
  const q=armPoint(b,gateDistance(b)),s=armPoint(b,gateDistance(b)+v)
  let length=0
  const knots=[p],chain=[0]
  for(let i=1;i<=240;i++){
    const t=i/240,h=1-t
    const next=p.map((x,j)=>x*h*h*h+3*r[j]*t*h*h+3*s[j]*t*t*h+q[j]*t*t*t)
    length+=Math.hypot(next[0]-knots[i-1][0],next[1]-knots[i-1][1])
    knots.push(next);chain.push(length)
  }
  const metres=Math.round(length),points=[]
  for(let i=0,k=1;i<=metres;i++){
    const at=i*length/metres
    while(k<240&&chain[k]<at)k++
    const t=(at-chain[k-1])/(chain[k]-chain[k-1])
    points.push(knots[k-1].map((x,j)=>x+(knots[k][j]-x)*t))
  }
  return {a,b,points,metres}
}
export const marketRoutes=[bezier('ka','kr',26,27),bezier('ka','py',18.85,19.5),bezier('py','kr',23.8,31.9)]

/** @type {Map<string, Leg['points']>} */
const routes=new Map()
for(const {a,b,points} of marketRoutes){
  routes.set(a+'/'+b,points)
  routes.set(b+'/'+a,points.slice().reverse())
}

/**
 * @param {string} a
 * @param {string} b
 */
export function marketLeg(a,b){
  const path=routes.get(a+'/'+b)
  if(!path)return
  return [armPoint(a,12),...path,armPoint(b,-12)]
}

// Smoothing the two approaches independently would put the rail a few
// metres out of place on the inside of the curves. Restore the survey
// after smoothing and switch interpolation, up to both station centres.
/**
 * @param {Service} service
 * @param {Float64Array} x
 * @param {Float64Array} z
 */
export function fitMarket(service,x,z){
  const {stops}=service
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i]
    const path=routes.get(a.id+'/'+b.id)
    if(!path)continue
    const km=a.pos+600+gateDistance(a.id)-12
    for(let d=0;d<path.length;d++){
      x[km+d]=path[d][0];z[km+d]=path[d][1]
    }
    for(const [id,sign] of /** @type {const} */ ([[a.id,1],[b.id,-1]])){
      const offset=sign===1?km:km+path.length-1
      for(let d=1;d<=gateDistance(id)-3;d++){
        const [u,v]=armPoint(id,gateDistance(id)-d)
        x[offset-sign*d]=u
        z[offset-sign*d]=v
      }
    }
  }
}

/** @type {WeakMap<Track, {start: number, end: number, arms: string[]}[]>} */
const cache=new WeakMap()
/** @param {Track} track */
export function marketSpans(track){
  const cached=cache.get(track)
  if(cached)return cached
  const {route,low,high}=track
  const spans=[]
  for(let i=low;i<=high;i++){
    const a=route.stops[i]
    if(!marketArm(a.id))continue
    const b=route.stops[i+1]
    if(i<high&&routes.has(a.id+'/'+b.id)){
      spans.push({start:a.pos+gateDistance(a.id)-12,end:b.pos-gateDistance(b.id)-12,
        arms:[a.id,b.id]})
    }else if(i===high&&!marketArm(route.ids[i-1])){
      // A service ending at the bay must not draw an imaginary main line
      // beyond the buffer stop.
      spans.push({start:a.pos+gateDistance(a.id)-12,end:Infinity,arms:[a.id]})
    }
    if(i===low&&!marketArm(b?.id)){
      spans.push({start:-Infinity,end:a.pos-gateDistance(a.id)-12,arms:[a.id]})
    }
  }
  cache.set(track,spans)
  return spans
}

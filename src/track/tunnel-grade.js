// The road tiles are at 11.30, with a running rail 0.07 above the local
// track frame. Depths are relative to the city datum. Marktplatz's two
// halls and the short wye share a common grade. The 21 cm step in the
// terminating track is applied to the through profile by assignBay.
// Design data: https://de.wikipedia.org/wiki/Kombilösung_(Karlsruhe)
// The open sections are fitted to LGL DGM1 and DOM1 (www.lgl-bw.de).
/** @import {Ramp, Service, Stop} from '../types.js' */
/** @typedef {(s: number) => number} Height */
const street=11.30,head=.07,surface=11.50
/** @type {Record<string, number>} */
const depth={eu:13,ka:13,py:13,kr:13,du:11,et:14,ko:7.1}
/** @param {string} id */
const floor=id=>street-head-depth[id]
export const marketLevel=floor('ka')

// Max gradient, bottom radius, top radius, distance from the mapped end
// of the retaining walls to the end of the crest. The western crest is
// shortened to fit its surveyed cutting on the level Karlsruhe street grid.
/** @type {Record<string, [number, number, number, number]>} */
const ramps={
  mu:[.0495,5000,1300,22],
  go:[.032,2000,1600,22],
  au:[.035,3000,1600,20]
}
/**
 * @param {Stop} a
 * @param {Stop} b
 * @param {number} mouth
 * @param {number} street
 */
export function designRamp(a,b,mouth,street){
  const down=a.surface,dir=down?-1:1,site=down?a.id:b.id
  const [slope,sag,crest,tail]=ramps[site]
  const bottom=floor(down?b.id:a.id)
  const length=(surface-bottom)/slope+.5*slope*(sag+crest)
  const outer=street+dir*tail
  const inner=outer-dir*length
  return {down,mouth,street,inner,outer,site,slope,sag,crest,bottom,length,
    start:Math.min(inner,outer),end:Math.max(inner,outer)}
}

// Integrate two linear changes of gradient and the constant slope
// between them. The very same curve is traversed in either direction.
/**
 * @param {Ramp} r
 * @param {number} s
 */
export function rampHeight(r,s){
  const x=(r.down?1:-1)*(s-r.outer)
  if(x<=0)return surface
  if(x>=r.length)return r.bottom
  if(x<r.slope*r.crest)return surface-x*x/(2*r.crest)
  if(r.length-x<r.slope*r.sag)return r.bottom+(r.length-x)**2/(2*r.sag)
  return surface-r.slope*(x-.5*r.slope*r.crest)
}

// Interpolate only between the 106 m station halls. Keep the whole
// boarding area level, including while changing routes at the wye.
/**
 * @param {Stop} a
 * @param {Stop} b
 * @returns {Height}
 */
function link(a,b){
  const lo=a.pos+41,hi=b.pos-65,y=floor(a.id),target=floor(b.id)
  if(y===target)return ()=>y
  const length=hi-lo,blend=Math.min(18,length*.2)
  const gradient=(target-y)/(length-blend)
  return s=>{
    if(s<=lo)return y
    if(s>=hi)return target
    if(s<lo+blend)return y+.5*gradient*(s-lo)**2/blend
    if(s>hi-blend)return target-.5*gradient*(hi-s)**2/blend
    return y+gradient*(s-lo-.5*blend)
  }
}
/**
 * @param {Service} service
 * @returns {((s: number) => number | undefined) | null}
 */
export function cityProfile({stops,ramps}){
  if(!stops.some(stop=>!stop.surface))return null
  /** @type {{start: number, end: number, sample: Height}[]} */
  const spans=[]
  let index=0
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i]
    if(a.surface&&b.surface)continue
    let start=a.pos,end=b.pos
    /** @type {Height} */
    let sample
    if(a.surface!==b.surface){
      const r=ramps[index++]
      if(a.surface)start=r.outer
      else end=r.outer
      sample=s=>rampHeight(r,s)
    }else sample=link(a,b)
    if(i===1&&!a.surface)start=-Infinity
    if(i===stops.length-1&&!b.surface)end=Infinity
    spans.push({start,end,sample})
  }
  return s=>{
    for(const span of spans){
      if(s<span.start)break
      if(s<=span.end)return span.sample(s)
    }
  }
}

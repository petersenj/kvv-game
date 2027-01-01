import { smooth } from '../shared/math.js'
/** @import {Branch, Stop, Track} from '../types.js' */
// Marktplatz (Pyramide), terminal track 5. The main centre line is shared
// by every service. Only a train using the bay takes the easterly turnout.
// The OSM rails 258768290 / 1226629402 rejoin at (396.95, -505.18).
// The connection to track 3 follows crossover 310344124 to (387.77, -409).
export const approachEnd=204
export const baySide=14.12
export const bayDepth=-.21
// The bay track runs straight along its platform, which ends 40 m south of the
// middle of the hall. It then turns west, crosses the chamber in a straight
// line at about 15 degrees and joins track 4 on a second curve. The lengths
// follow way 1226629402 relative to track 4 (OSM, 2026-12-25).
export const bayEnd=40,joint=106
const [bend,straight]=[59,90],slope=1/((straight-bend)+(bend-bayEnd+joint-straight)*.5)
/** @param {number} d */
export const turnout=d=>{
  if(d<=bayEnd)return 1
  if(d>=joint)return 0
  if(d<bend)return 1-slope*(d-bayEnd)**2/(2*(bend-bayEnd))
  if(d>straight)return slope*(joint-d)**2/(2*(joint-straight))
  return 1-slope*(d-(bayEnd+bend)*.5)
}
/** @param {number} d */
export const crossing=d=>smooth((d-158)/40)
/** @type {(station: number, sign: number, s: number) => number} */
export const projection=(station,sign,s)=>sign*(station-12-s)
/**
 * @param {Stop} stop
 * @returns {Branch}
 */
export function bayJunction(stop){
  return {kind:'bay',pos:stop.pos-118,stationIndex:stop.index,title:'Marktplatz',
    index:stop.bay?1:0,target:stop.bay?'Gleis 5':'Gleis 4',
    options:[{id:'4',name:'Gleis 4 · Durchfahrt',yaw:0,services:['Kaiserstraße oder Kronenplatz']},
      {id:'5',name:'Gleis 5 · Endhalt',yaw:.65,services:['Marktplatz (Pyramide)']}]}
}

/**
 * @param {Track} track
 * @param {Stop} stop
 */
export function assignBay(track,stop){
  const north=stop.index>0,sign=north?1:-1
  /** @type {Track} */
  const main=Object.assign(Object.create(Object.getPrototypeOf(track)),track)
  track.bayMain=main
  /** @param {number} s */
  const at=s=>{
    const nominal=projection(stop.pos,sign,s)
    if(nominal>=approachEnd)return main.frame(s)
    // Even this out beyond the train at the platform, so that it does not move
    // when it changes direction.
    const forward=6.5*(1-smooth((nominal-46)/57))
    const d=nominal-sign*forward
    const f=main.frame(s+forward),blend=turnout(d)
    const x=north?baySide*blend:-(baySide*blend+3.75*(1-crossing(d)))
    return {...f,x:f.x+f.c*x,z:f.z+f.b*x,y:f.y+bayDepth*blend}
  }
  track.frame=s=>{
    if(projection(stop.pos,sign,s)>=approachEnd)return main.frame(s)
    const p=at(s),a=at(s-.2),b=at(s+.2)
    p.a=Math.atan2(b.x-a.x,a.z-b.z)
    p.c=Math.cos(p.a);p.b=Math.sin(p.a)
    return p
  }
  track.height=s=>projection(stop.pos,sign,s)>=approachEnd?main.height(s):at(s).y
  track.singleAt=s=>projection(stop.pos,sign,s)<approachEnd||main.singleAt(s)
}

import { smooth } from '../shared/math.js'
// Marktplatz (Pyramide), terminal track 5. The main centre line is shared
// by every service. Only a train using the bay takes the easterly turnout.
// The OSM rails 258768290 / 1226629402 rejoin at (396.95, -505.18).
// The connection to track 3 follows crossover 310344124 to (387.77, -409).
export const approachEnd=204
export const baySide=14.12
export const bayDepth=-.21
export const turnout=d=>1-smooth((d-53)/(102-53))
export const crossing=d=>smooth((d-158)/40)
export const projection=(station,sign,s)=>sign*(station-12-s)
export function bayJunction(stop){
  return {kind:'bay',pos:stop.pos-118,stationIndex:stop.index,title:'Marktplatz',
    index:stop.bay?1:0,target:stop.bay?'Gleis 5':'Gleis 4',
    options:[{id:'4',name:'Gleis 4 · Durchfahrt',yaw:0,services:['Kaiserstraße oder Kronenplatz']},
      {id:'5',name:'Gleis 5 · Endhalt',yaw:.65,services:['Marktplatz (Pyramide)']}]}
}

export function assignBay(track,stop){
  const north=stop.index>0,sign=north?1:-1
  const main=Object.assign(Object.create(Object.getPrototypeOf(track)),track)
  track.bayMain=main
  const at=s=>{
    const nominal=projection(stop.pos,sign,s)
    if(nominal>=approachEnd)return main.frame(s)
    const forward=6.5*(1-smooth((nominal-29)/72))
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

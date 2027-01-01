import {S} from '../../rendering/geometry.js'
import {clamp} from '../../shared/math.js'

// Ebertstraße: 34 cm tram platforms 1 and 2 in the west, a level pedestrian
// crossing, and lower bus platforms A and B in the east. Stairs lead from
// their eastern ends to the passage below the street (ebert-stairs.js).
// © OpenStreetMap contributors, 2026-12-25, ODbL 1.0. The bus kerbs have no
// mapped height; 18 cm is estimated, as are the ramps and the bus shelters.
const sites={
  1:{west:[-332.4,960],crossing:[-242.2,970.6],east:[-214.7,974.4],bus:'A',
    roof:[-260.1,968.6],shelter:[-231.7,971.9],pole:[-236.2,971.2]},
  2:{west:[-334.8,968.5],crossing:[-242.6,979.7],east:[-215.8,982.7],bus:'B',
    shelter:[-231.9,980.8],pole:[-220.8,982.1],signal:[-244.6,979]}
}
const walk=1.5,ramp=3.6,busRamp=2.4,flush=.045,busLevel=.25

export function ebertstrasseLayout(platforms,along,rows,makePlatform){
  for(const p of platforms){
    const site=sites[p.ref],row=site&&rows.find(row=>row.ref===site.bus)
    if(!row)continue
    const west=along(...site.west),middle=along(...site.crossing),east=along(...site.east)
    // Distance from the crossing, positive towards the tram platform.
    const sign=Math.sign(west-middle),from=z=>(z-middle)*sign
    const span=(a,b)=>[a,b].sort((a,b)=>a-b)
    const low=middle+sign*(walk+ramp),high=west-sign*ramp,lower=middle-sign*(walk+busRamp)
    const level=p.base,length=from(west)

    const q=makePlatform(p.dir,{...row,cm:18,stairs:[],crossings:[],shelters:[]})
    ;[q.minZ,q.maxZ]=span(east,lower)
    q.frontRamp=sign>0?0:busRamp
    q.backRamp=sign>0?busRamp:0
    q.ref=site.bus
    q.base=busLevel
    q.fences=[span(east,lower)]
    q.access=[]
    q.stopEnd=along(...site.pole)
    q.roofs=[{z:along(...site.shelter),length:4.4,depth:1.45,back:q.outer-.2,height:2.75}]
    q.height=z=>flush+(busLevel-flush)*clamp((-from(z)-walk)/busRamp,0,1)

    ;[p.minZ,p.maxZ]=span(low,high)
    p.frontRamp=p.backRamp=ramp
    p.fences=[span(low,high)]
    p.access=[]
    if(site.roof)p.roofs=[{z:along(...site.roof),length:8.6,depth:1.6,back:p.outer-.3,height:3}]
    if(site.signal)p.signalZ=p.active?along(...site.signal):undefined
    p.height=z=>{
      const d=from(z)
      return d<0?q.height(z):flush+(level-flush)*clamp(Math.min((d-walk)/ramp,(length-d)/ramp),0,1)
    }
    p.bus=q
    p.walk=[middle-walk,middle+walk]
  }
}

// The flush crossing between the two platforms, up to the middle of the pair.
export function ebertstrasseCrossing(b,p){
  const {at,edge,outer,dir,walk:[a,c]}=p,z=(a+c)*.5
  b.box(at((edge+outer)*.5),.2,z,outer-edge,.34,c-a,0x9d9e99,S.concrete)
  b.quad([at(edge),.375,a],[at(outer),.375,a],[at(outer),.375,c],[at(edge),.375,c],0x9fa19f,S.pavers)
  // Down to the carriageway behind the platform.
  b.quad([at(outer),.375,a],[at(outer+.7),.166,a],[at(outer+.7),.166,c],[at(outer),.375,c],0x8f918e,S.asphalt)
  for(const x of [edge+.36,outer-.36])b.box(at(x),.379,z,.6,.012,c-a-.1,0xe1e1da,S.tactile)
  // Broken white lines across the running rail and half of the gap beside it.
  const inner=dir*(at(0)-at(1.8))<0?-1.75:0
  for(const v of [a+.06,c-.06])for(let x=inner;x<edge-.1;x+=.5)
    b.box(at(x+.14),.047,v,.28,.012,.12,0xe8e6dc,S.asphalt)
}

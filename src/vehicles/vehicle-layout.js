import fleet from '../data/vehicle-types.js'
import { lengths as localLengthsModel,pitch as localPitchModel,doors as doorCentersModel } from './models/net-2012.js'
import { regionalDoors as regionalDoorsModel } from './models/et-2010.js'
import { lengths as shortLengthsModel,pitch as shortPitchModel,length as shortLengthModel,doors as shortDoorsModel } from './models/gt6-70d-n.js'
import { lengths as longLengthsModel,pitch as longPitchModel,length as longLengthModel,doors as longDoorsModel } from './models/gt8-70d-n.js'
import { length as dualLength,doors as dualDoors,interiorFloor,entranceStep } from './models/gt8-100c-2s.js'

// Metres aft of the front coupler. All door, passenger and platform
// calculations share these centres, including the short request stops.
// VBK Citylink, side elevation on p. 25. The drawing is scaled to
// the published 37.2 m length. Offsets and articulation gaps are estimates.
export const localLengths=localLengthsModel
export const localPitch=localPitchModel
export const doorCenters=doorCentersModel
export const regionalDoors=regionalDoorsModel
export const sprintDoors=[5.2,14.8]
// Estimated from the GT6 side elevation and fitted to the published lengths
// over couplers. The GT8's door-bearing middle section is an estimate.
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt670dn-X800.gif
export const longLengths=longLengthsModel
export const longPitch=longPitchModel
export const longLength=longLengthModel
export const longDoors=longDoorsModel
export const shortLengths=shortLengthsModel
export const shortPitch=shortPitchModel
export const shortLength=shortLengthModel
export const shortDoors=shortDoorsModel
// Local window edges in each section, from front to rear.
const gtEndWindows=[[1.048,1.87,true],[2.29,3.9],[4.08,5.68],[7.68,9.97],[11.96,12.72]]
const gtRearWindows=gtEndWindows.map(([a,b,cab])=>[longLengths[4]-b,longLengths[4]-a,cab]).reverse()
const gtShortWindows=[[.31,2.59]]
const gtMiddleWindows=[[.31,2.05],[3.85,5.59]]
export const gt6Windows=[gtEndWindows,gtShortWindows,gtRearWindows]
export const gt8Windows=[gtEndWindows,gtShortWindows,gtMiddleWindows,gtShortWindows,gtRearWindows]
// Free space between the noses of two coupled vehicles.
export const couplerGap=.9
const codeOf=service=>service.vehicle||service.id
export function vehicleType(service){
  if(service.sprint)return 'sprint'
  if(service.vehicle==='DBRegio')return 'DBRegio'
  const code=codeOf(service)
  for(const [type,config] of Object.entries(fleet.types)){
    if(config.lines.includes(code))return type
  }
  for(const [type,config] of Object.entries(fleet.types)){
    if(config.prefixes?.some(prefix=>String(code).startsWith(prefix)))return type
  }
  return fleet.default
}
// Mainline vehicles board at raised platforms. Both dual-voltage types share these.
export const regionalVehicle=service=>['regional','dual'].includes(vehicleType(service.sprint?{...service,sprint:false}:service))
export const dualVehicle=service=>vehicleType(service)==='dual'
// Height of the door sill, and of any steps between the sill and the saloon.
export const entrance=service=>({floor:regionalVehicle(service)?entranceStep:.43,
  stairs:dualVehicle(service)?interiorFloor-entranceStep:0})
export const shortVehicle=service=>vehicleType(service)==='short'
export const longVehicle=service=>vehicleType(service)==='long'
export const rightSideOnly=service=>shortVehicle(service)||longVehicle(service)
// Doors on both sides and a cab at each end, so it can reverse at a stub track.
export const bidirectionalVehicle=service=>!rightSideOnly(service)
export const coupledVehicle=service=>!service.sprint&&fleet.coupledLines.includes(codeOf(service))
export function vehicleMaxSpeed(service){
  const type=vehicleType(service),speed=fleet.types[type]?.maxSpeed
  if(!Number.isFinite(speed)||speed<=0)throw Error('Invalid maximum speed for vehicle type '+type)
  return speed
}
export const unitLength=service=>service.sprint?20:shortVehicle(service)?shortLength:longVehicle(service)?longLength:dualVehicle(service)?dualLength:regionalVehicle(service)?37:37.2
export const unitDoorCentersFor=service=>service.sprint?sprintDoors:shortVehicle(service)?shortDoors:longVehicle(service)?longDoors:dualVehicle(service)?dualDoors:regionalVehicle(service)?regionalDoors:doorCenters
export const vehicleLength=service=>service.vehicle==='DBRegio'&&!service.sprint?67:coupledVehicle(service)?2*unitLength(service)+couplerGap:unitLength(service)
const coupledDoors=new Map()
export function doorCentersFor(service){
  const doors=unitDoorCentersFor(service)
  if(!coupledVehicle(service))return doors
  const shift=unitLength(service)+couplerGap
  if(!coupledDoors.has(doors))coupledDoors.set(doors,new Map())
  const byShift=coupledDoors.get(doors)
  if(!byShift.has(shift))byShift.set(shift,[...doors,...doors.map(d=>d+shift)])
  return byShift.get(shift)
}

// Use the full opposing train in both the renderer and road reservations.
// The counter runs towards decreasing chainage, with its tail ahead in s.
export function counterFits(track,s,length){
  const {stops}=track.route
  if(s<stops[track.low].pos||s+length>stops[track.high].pos)return false
  for(let d=0;d<length;d+=4)if(track.singleAt(s+d))return false
  return !track.singleAt(s+length)
}

// Centre of the outside destination display on a side wall, or null if there is no room.
// The GT6 has two doors per end section and none in the short centre section.
export function sideDisplay(car,start,end,openings){
  if(!openings.length||end-start<8)return null
  if(openings.length>1)return (openings[0]+openings[1])/2
  if(car===1)return (start+end)/2-2.61
  return car===0?(start+openings[0]-.72)/2:(openings[0]+.72+end)/2
}

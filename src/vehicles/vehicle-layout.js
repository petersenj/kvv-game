import fleet from '../data/vehicle-types.json' with {type:'json'}

// Metres aft of the front coupler. All door, passenger and platform
// calculations share these centres, including the short request stops.
// VBK Citylink, side elevation on p. 25. The drawing is scaled to
// the published 37.2 m length. Offsets and articulation gaps are estimates.
export const localLengths=[12.9,10.66,12.9]
export const localPitch=.37
export const doorCenters=[6.73,10.85,18.6,26.35,30.47]
export const regionalDoors=[5.51,10.74,26.26,31.49]
export const sprintDoors=[5.2,14.8]
// Estimated from the GT6 side elevation and fitted to the published lengths
// over couplers. The GT8's door-bearing middle section is an estimate.
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt670dn-X800.gif
export const longLengths=[12.793,2.9,5.9,2.9,12.793]
export const longPitch=.6
export const longLength=39.686
export const longDoors=[6.7,10.96,19.843,28.726,32.986]
export const shortLengths=[longLengths[0],longLengths[1],longLengths[4]]
export const shortPitch=longPitch
export const shortLength=29.686
export const shortDoors=[6.7,10.96,18.726,22.986]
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
  const code=codeOf(service)
  for(const [type,config] of Object.entries(fleet.types)){
    if(config.lines.includes(code))return type
  }
  for(const [type,config] of Object.entries(fleet.types)){
    if(config.prefixes?.some(prefix=>String(code).startsWith(prefix)))return type
  }
  return fleet.default
}
export const regionalVehicle=service=>vehicleType(service.sprint?{...service,sprint:false}:service)==='regional'
export const shortVehicle=service=>vehicleType(service)==='short'
export const longVehicle=service=>vehicleType(service)==='long'
export const rightSideOnly=service=>shortVehicle(service)||longVehicle(service)
export const coupledVehicle=service=>!service.sprint&&fleet.coupledLines.includes(codeOf(service))
export function vehicleMaxSpeed(service){
  const type=vehicleType(service),speed=fleet.types[type]?.maxSpeed
  if(!Number.isFinite(speed)||speed<=0)throw Error('Invalid maximum speed for vehicle type '+type)
  return speed
}
export const unitLength=service=>service.sprint?20:shortVehicle(service)?shortLength:longVehicle(service)?longLength:regionalVehicle(service)?37:37.2
export const unitDoorCentersFor=service=>service.sprint?sprintDoors:shortVehicle(service)?shortDoors:longVehicle(service)?longDoors:regionalVehicle(service)?regionalDoors:doorCenters
export const vehicleLength=service=>coupledVehicle(service)?2*unitLength(service)+couplerGap:unitLength(service)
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

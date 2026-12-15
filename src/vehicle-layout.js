// Metres aft of the front coupler. All door, passenger and platform
// calculations share these centres, including the short request stops.
// VBK Citylink, side elevation on p. 25. The drawing is scaled to
// the published 37.2 m length. Offsets and articulation gaps are estimates.
export const localLengths=[12.9,10.66,12.9]
export const localPitch=.37
export const doorCenters=[6.73,10.85,18.6,26.35,30.47]
export const regionalDoors=[5.51,10.74,26.26,31.49]
export const sprintDoors=[5.2,14.8]
// Short vehicle of lines 1, 5 and S2: 29.9 m of sections including the usual articulation gaps.
export const shortLengths=[12.08,5,12.08]
export const shortPitch=localPitch
export const shortDoors=[5,9,20.9,24.9]
// Free space between the noses of two coupled vehicles.
export const couplerGap=.9
const codeOf=service=>service.vehicle||service.id
export function regionalVehicle(service){
  const code=service.vehicle||service.id
  return code==='6'||code==='ET2010'||(/^(?:S|FEX)/.test(code)&&!['S1','S11','S12','S2'].includes(code))
}
export const shortVehicle=service=>!service.sprint&&['1','5','S2'].includes(codeOf(service))
export const coupledVehicle=service=>!service.sprint&&['1','S1','S11','S2','S5','ET2010'].includes(codeOf(service))
export const shortLength=29.9
export const unitLength=service=>service.sprint?20:shortVehicle(service)?shortLength:regionalVehicle(service)?37:37.2
export const unitDoorCentersFor=service=>service.sprint?sprintDoors:shortVehicle(service)?shortDoors:regionalVehicle(service)?regionalDoors:doorCenters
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

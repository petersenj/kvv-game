// Metres aft of the front coupler. All door, passenger and platform
// calculations share these centres, including the short request stops.
// VBK Citylink, side elevation on p. 25. The drawing is scaled to
// the published 37.2 m length. Offsets and articulation gaps are estimates.
export const localLengths=[12.9,10.66,12.9]
export const localPitch=.37
export const doorCenters=[6.73,10.85,18.6,26.35,30.47]
export const regionalDoors=[5.51,10.74,26.26,31.49]
export const sprintDoors=[5.2,14.8]
export const vehicleLength=service=>service.sprint?20:regionalVehicle(service)?37:37.2
const codeOf=service=>service.vehicle||service.id
export function regionalVehicle(service){
  const code=codeOf(service)
  return /^(?:S|FEX|6)/.test(code)&&!['S1','S11','S12','S2'].includes(code)
}
}
export const doorCentersFor=service=>service.sprint?sprintDoors:regionalVehicle(service)?regionalDoors:doorCenters

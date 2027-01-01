import {regionalUnit} from './yard-trains-regio.js'

// Reuse the yard train's body tooling and destination atlas. On the main
// line two longer cabs and a two-door centre car span 67 m over couplers.
export function makeRegionalCounter(mat,service){
  const unit=regionalUnit(mat,'red',0,[23,20,23])
  let line,target
  function setDestination(code,name){
    if(line===code&&target===name)return
    line=code;target=name
    unit.setDestination(code,name)
    unit.group.name=code+' · '+name
  }
  setDestination(service.id,service.destination)
  // Mainline units show steady white and red markers, no tram indicators.
  return {...unit,setDestination,signal(){}}
}

// These waypoints join mapped rail segments. In the 11 December 2026 KVV
// working they are not passenger calls. Keep the platforms and running rails
// in the scene. The event-only Tierheim and occasional Maxau calls can
// still be selected explicitly as start or destination.
const bypass={
  '4':['k80'],
  '18':['k9','k10'],
  S4:['k1510'],
  S12:['k1206','k1207','k1208','k1209','k1210','08215:1220','08215:1237'],
  S52:['k1700'],
  'S6 Hauptbahnhof - Bad Wildbad Kurpark':['k1521'],
  'S2 Hauptbahnhof - Messe':['08215:212']
}
export function passesStation(key,id){
  if(id==='k309')return true
  if(!key)return false
  return !!bypass[key]?.includes(id)||!!bypass[key.split(' ')[0]]?.includes(id)
}
export function passages(ids,key){
  return ids.filter((id,i)=>i>0&&i<ids.length-1&&passesStation(key,id))
}

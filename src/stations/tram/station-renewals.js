import { tramDimensions } from './station-dimensions.js'

// Service resumed on 23 November 2026. The OSM extract still shows the
// former short, staggered platforms. Anchor both new faces to the GTFS
// stop on the new side of the crossing. Widths and lengths follow the
// approved plans. Shelter, light and display offsets are approximate.
// At Fächerbad the GTFS centre would put the northern ramps into the junction.
// The platforms begin south of its crossing, 9.7 m further on.
// Each pair gives x, z, width, shelter offset and display offset.
const sites={
  k404:[-52.65,[3423.61,-1944.55,3,-7.3,17],[3431.06,-1938.86,2.75,7.3,-17]],
  k405:[-79.1,[3647.84,-2413.51,2.5,14.2,24.5],[3655.98,-2411.94,2.5,13.8,-19]],
  k406:[44.12,[3626.64,-2895.78,3,-7,19],[3632.84,-2902.17,2.5,7,-19]],
  k407:[-56.27,[3224.06,-3179.21,3.7,11,22],[3231.86,-3174.01,3,-11,-22]],
  k408:[-55.99,[3421.18,-3470.79,2.5,9.3,20],[3428.14,-3466.09,2.5,-7,-20]]
}

function platform(id,ref){
  const [x,z,width,roof,display]=sites[id][ref]
  const {height,length}=tramDimensions({id},ref)
  const info={lamps:[-length/2+4,-13,13,length/2-4],bins:[-roof*.46]}
  if(id==='k405'){
    info.apron={x:4.54,rise:.02}
    info.fence=[[-31,roof-4.9],[roof+4.9,31]]
  }
  // The panels at Sinsheimer Straße stand behind the platform towards Waldstadt
  // and leave the shelter open.
  if(id==='k404'&&ref===2){
    info.panels=true
    info.fence=[[-31,roof-4.1],[roof+4.1,31]]
  }
  const ticket=id==='k404'||id==='k408'&&ref===1?[roof-Math.sign(roof)*7]:[]
  return [x,z,sites[id][0],length,width,height,0,119,String(ref),
    [[roof,id==='k405'?8.1:7.6,1.58]],ticket,[display],[],[],[],[roof],info]
}
export const waldstadtPlatforms=Object.fromEntries(Object.keys(sites).map(id=>
  [id,[platform(id,1),platform(id,2)]]))

// 23 November KVV line diagrams give a step of about 20 cm from the
// pavement to low-floor trams. Use the old nominal 15 cm kerb in the
// scene where an actual height is not tagged. Such estimates never go
// into the dimensions returned to the station menu.
const lowKerbs=new Set(['k37','k40','k44','k522','k523','k524','k525','k602'])
// Durlach Schlossplatz is almost level with the street. OSM gives a height
// only for the raised part of the platform towards Auer Straße.
const streetKerbs=new Set(['k17'])

// The outlines mapped here end at the footpaths that cross the track, so they
// include the sloping ends. Each entry has the length of one end. The outlines
// at Karl-Wilhelm-Platz (ways 172133013 and 172133015) end inside the
// roundabout, before the two roadways that cross the tracks.
const outlined={k401:3.3,k409:6.2,k411:6.2}
// Fences with solid grey panels. The survey data gives only their extent.
const panelled=new Set(['k401','k402','k402s'])

export function surveyedFace(stop,row,active){
  if(!stop.surface||!row)return row
  if(outlined[stop.id])row={...row,outlined:outlined[stop.id]}
  if(panelled.has(stop.id)&&row.fence)row={...row,rail:0,panels:true}
  // Posts with hanging chains, OSM way 300213750. It passes behind the shelter.
  if(stop.id==='k403'&&row.ref==='2')row={...row,rail:0,chain:true,fence:[[-38.8,-24.2],[-17.8,41.3]]}
  // Osteroder Straße: the platform data is older than the OSM extract of 1 January
  // 2027. That has fence_type=panel on the side of the street (ways 537235714
  // and 537235715) and a wall on the other, see build-waldstadt-line.mjs.
  if(stop.id==='k411')row=row.rail?{...row,rail:0,panels:true}:{...row,fence:[]}
  const ref=row.ref||(active?stop.platformCode:stop.oppositeCode)
  const details=tramDimensions(stop,ref)
  if(!details){
    if(!row.cm&&lowKerbs.has(stop.id))return {...row,cm:15}
    if(!row.cm&&streetKerbs.has(stop.id))return {...row,cm:5}
    return row
  }
  // The GTFS reference for a shared boarding edge can denote either
  // section. Keep the separately mapped heights on split platforms.
  if(row.extra||details.operator==='OSM'&&!details.length)return row
  const face={...row,cm:details.height}
  if(details.length){
    face.length=details.length
    face.listedLength=details.length
  }
  if(stop.id==='k521')face.width=ref==='1'?2.8:3.5
  if(stop.id==='k1101')face.width=ref==='1'?2.5:2.7
  if(stop.id==='k204')face.width=3
  if(stop.id==='k205')face.width=2.5
  if(stop.id==='k206'||stop.id==='k209')face.width=ref==='1'?3:2.5
  if(stop.id==='k305'){
    // The outbound side shares a foot/cycle path. The approved plan
    // puts the shelter on the inbound platform only.
    face.width=ref==='1'?3:2.5
    if(ref==='1')face.flags=16|32|64|8
  }
  if(stop.id==='k408'&&ref==='2'){
    // The ten-metre bus bay at the Jägerhaus end is 18 cm above
    // the roadway. The connection to the tram is a short incline.
    face.bus=true
    face.extra={...row,along:row.along+41*row.sign,length:10,cm:18,
      flags:64,lamps:[],shelters:[],machines:[],displays:[],bins:[],benches:[]}
  }
  return face
}

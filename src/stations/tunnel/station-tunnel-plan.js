// Plan coordinates are metres from the middle of the hall. Positive runs
// east on Kaiserstraße or south on Ettlinger Straße. Plus is the north or
// east platform, minus is the south or west one. Mirror the whole building
// when reversing, including the staggered lifts and connecting galleries.
//
// Locations rounded from the platform outlines, stairs and lift nodes in
// OpenStreetMap (© OpenStreetMap contributors, ODbL). Concourse connections
// and transfer directions checked against the seven KVV 3D area plans.
//
// https://www.kvv.de/liniennetz/haltestellen.html
// https://www.allmannwappner.com/de/projekte/12094/stadtbahntunnel-karlsruhe
// https://www.adac.de/der-adac/regionalclubs/nordbaden/kombiloesung/kombiloesung-haltestellen/
//
// The architectural sections are interpretations of photographs. The 106 m
// cut-out, rail elevations and stopping tolerance come from the simulation.
// A flight is [foot, direction of ascent, lanes, inside edge, run, optional
// lateral displacement]. Lanes are stairs (s) or escalators (e). Separate
// glass shafts are [centre, distance out from the running rail, door face,
// optional OSM lift house ID for the cars that continue to street level].
import { bayEnd } from '../../track/pyramid.js'

export const pyramidWall=7.46
const plans={
  du:{
    height:9.55,bridges:[[-36,6.6,-.26],[42,8,.27]],
    exits:['Kaiserstraße · KIT-Campus Süd','Bernhardusplatz · Durlacher Allee'],
    plus:{wall:7.1,flights:[[-21,-1,'se',5.81,14],[34,1,'ese',6.3,12,4.6]],
      lifts:[[-16,6.12,1],[48.7,5.63,-1,638704474]],names:[-41,-6,19],seats:[-7.15,-4.85,17.85,20.15],posters:[9],routes:[.25],round:[-29.4,26.8]},
    minus:{wall:7.12,flights:[[-22,-1,'se',5.55,13],[28,1,'se',5.85,16.9]],
      lifts:[[-49,5.83,1,1122435512],[22,6,-1,620700140]],names:[-4.85,10.4,39],seats:[-6,-3.7,9.25,11.55],posters:[-14.2],routes:[3.8]}
  },
  kr:{
    height:9.51,bridges:[[-47.7,8,0],[17,5.3,-.89],[48.1,8,0]],
    exits:['Kaiserstraße · Kronenplatz','KIT-Campus Süd · Englerstraße'],
    plus:{wall:8.25,flights:[[-41,-1,'ee',4.76,11],[9,-1,'s',7.31,13,9.9],[40,1,'es',4.94,12]],
      lifts:[[14.2,7.63,1,1011471131]],names:[-32,-7,26],seats:[-33.15,-30.85,-8.15,-5.85,24.85,27.15],posters:[-21],routes:[-15.6],mid:'Berliner Platz · Waldhornstraße'},
    minus:{wall:8.14,flights:[[-41,-1,'ee',4.72,11],[25.9,1,'s',7.25,10,7.56],[40,1,'es',4.72,12]],
      lifts:[[33.2,7.02,-1,274291115]],names:[-31,-7,17],seats:[-32.15,-29.85,-8.15,-5.85,15.85,18.15],posters:[4.5],routes:[-18.7],mid:'Waldhornstraße'}
  },
  ka:{
    height:9.7,bridges:[[-47,9.2,0],[2,5.8,0],[46.9,11.6,0]],
    exits:['Kaiserstraße · Ritterstraße','Schloss · Umstieg Pyramide'],
    plus:{wall:7.14,flights:[[-40,-1,'ee',4.45,12],[.4,1,'s',6.54,16],[40,1,'ee',4.45,12]],
      lifts:[[35.3,6.08,-1,772870493]],names:[-31,-8,17,28],seats:[-32.15,-29.85,-9.15,-6.85,15.85,18.15,27],posters:[-20.5],routes:[8.4],mid:'Kaiserstraße · Lammstraße'},
    minus:{wall:7.03,flights:[[-40,-1,'ee',4.45,12],[24.8,-1,'se',6.8,22],[40,1,'ee',4.45,12]],
      lifts:[[35.25,6.02,-1,758151844]],names:[-31,-8,14],seats:[-32.15,-29.85,-9.15,-6.85,12.85,15.15],posters:[3.2],routes:[-18],mid:'Kaiserstraße · Lammstraße'}
  },
  eu:{
    height:9.45,bridges:[[-44,14,0],[36.2,15.4,0]],
    exits:['Kaiserstraße · Douglasstraße','Karlstraße · Postgalerie'],
    plus:{wall:7.95,flights:[[-31.7,-1,'s',5.17,17.5],[7.6,1,'s',6.04,14.1],[27.4,1,'ee',4.95,13.9]],
      lifts:[[-26.65,6.86,1,313382604]],names:[-43,-15,15.7,42],seats:[-16.15,-13.85,14.55,16.85],posters:[-5.8],routes:[21.5]},
    minus:{wall:7.93,flights:[[-31.7,-1,'s',5.17,17.5],[7.6,1,'s',6.04,14.1],[27.4,1,'ee',4.95,13.9]],
      lifts:[[-14.15,6.86,1,1012825280]],names:[-42,-23,-2,16,42],seats:[-24.15,-21.85,-3.15,-.85,14.85,17.15],posters:[-8.6],routes:[21.5]}
  },
  py:{
    height:9.86,bridges:[[-35,18.5,0],[43.5,9,0]],
    exits:['Schloss · Umstieg Kaiserstraße','Marktplatz · Rathaus'],
    plus:{wall:pyramidWall,bay:true,bayEdge:12.698,flights:[[-16.2,-1,'ee',5.04,13.7],[-24,-1,'s',8.55,14.4],[26,1,'s',5.67,15.6]],
      lifts:[[-35.2,5.93,1]],names:[-45,44],seats:[-7.4,5.6],posters:[-21],routes:[31]},
    minus:{wall:8.2,flights:[[-16.1,-1,'s',6.91,12.41],[-29,-1,'e',5.08,13.8],[26,1,'s',6.42,15.6]],
      lifts:[[-22.87,5.49,-1,610022555]],names:[-42,-7,15,37],seats:[-8.15,-5.85,13.85,16.15,35.85,38.15],posters:[3],routes:[-34.4]}
  },
  et:{
    height:9.78,bridges:[[-47,9,0],[47,9,0]],underpass:true,
    exits:['Kriegsstraße · Einkaufszentrum','Ettlinger Straße · Staatstheater'],
    plus:{wall:7.05,flights:[[-32.15,-1,'ese',5.47,17.7],[31.8,1,'es',5.85,15.8]],
      lifts:[[-50.25,3.98,1],[50.25,4.02,-1]],names:[-40,-16,11,40],seats:[-17.15,-14.85,9.85,12.15],posters:[-5],routes:[19.8]},
    minus:{wall:7.05,flights:[[-32.35,-1,'ese',5.47,17.7],[31.8,1,'es',5.85,15.8]],
      lifts:[[-50.25,3.98,1],[50.25,4.02,-1]],names:[-40,-16,11,40],seats:[-17.15,-14.85,9.85,12.15],posters:[0],routes:[-7.6]}
  },
  ko:{
    height:5.86,bridges:[],daylight:true,
    exits:['Kongresszentrum · Nowackanlage','Kongresszentrum · Schützenstraße'],
    plus:{wall:6.25,flights:[[-32.7,-1,'s',5.03,16.55],[36.2,1,'ee',5.06,15.9]],
      lifts:[[-18.9,6.28,1,822840153]],names:[-41,-8,17,45],seats:[-9.15,-6.85,15.85,18.15],posters:[1.1],routes:[25],machine:8.4},
    minus:{wall:6.17,flights:[[-32.5,-1,'s',5.02,16.45],[36.2,1,'ee',5.03,15.9]],
      lifts:[[22.5,6.22,-1,822864700]],names:[-42,-15,12,44],seats:[-16.15,-13.85,10.85,13.15],posters:[-5.8],routes:[-22.3],machine:2.9}
  }
}

export const hallStart=-65,hallEnd=41,axis=-1.875
export const centre=-(hallStart+hallEnd)*.5,half=(hallEnd-hallStart)*.5
// The bay hall is shorter than the main one: its rear wall stands at the mapped
// northern end of the platform, just behind the buffer.
export const bayStart=-38.2,bayRear=-40.2,bayNose=centre-18.5
export function bayBounds(forward){
  const ends=[bayStart+1.6,bayEnd].map(d=>centre+forward*d-bayNose)
  return {minZ:Math.min(...ends),maxZ:Math.max(...ends)}
}
// Trains leaving the bay stop with the cab at the board at its entrance. The
// reference point of the stop lies 18.5 m beyond the hall centre either way.
export const entranceStop=bayEnd-.8
export const bayCoupledOffset=(leaving,length)=>
  leaving?entranceStop-18.5:length-entranceStop-18.5
export const floor=.375
export const ceilingAt=(plan,d)=>plan.underpass&&Math.abs(d)<15.2?6.05:plan.height

export function tunnelPlan(track,stop,profiles){
  const plan=plans[stop.id],f=track.frame(stop.pos)
  const horizontal=['eu','ka','kr','du'].includes(stop.id)
  const forward=Math.sign(horizontal?-f.b:f.c)||1
  const z=d=>centre+forward*d
  const sides=profiles.platforms.map(profile=>{
    const location=forward*profile.dir
    const spec=location===1?plan.plus:plan.minus
    const flights=spec.flights.map(([d,rise,lanes,inside,run,drift=0],n)=>({
      d,rise,lanes,inside,run,drift,
      label:spec.mid&&n===1?spec.mid:plan.exits[rise===1?1:0]
    }))
    const obstacles=[],access=[]
    const {at,dir,edge}=profile
    const obstacle=(d,span,inside)=>{
      obstacles.push([z(d),span*.5,Math.min(spec.wall-edge-.01,spec.wall-inside)])
    }
    for(const a of flights){
      obstacle(a.d+a.rise*a.run*.5,a.run+1,a.inside-.31)
      access.push(z(a.d-a.rise*1.48))
    }
    for(const [d,r] of spec.lifts)obstacle(d,3.38,r-1.21)
    for(const d of spec.seats)obstacle(d,1.56,spec.wall-.76)
    const bounds={...profile,outer:spec.wall,width:spec.wall-edge,access,obstacles}
    return {...spec,flights,at,dir,edge,location,profile,bounds,obstacle}
  })
  return {...plan,id:stop.id,forward,z,sides}
}

// Dedicated surface IDs keep the tunnel terrazzo separate from the street.
export const stone=25,wallStone=26,acoustic=27,skylight=28

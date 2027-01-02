// Lawns and street furniture on the two gardens of Karl-Wilhelm-Platz:
//   node scripts/build-karl-wilhelm-platz.mjs raw-data/karl-wilhelm-platz.json
//
// The input is an Overpass response with geometry, see scripts/README.md. All
// positions come from OpenStreetMap. The trees are part of waldstadt-trees.json.
import {readFileSync,writeFileSync} from 'node:fs'
import {getRailGraph} from '../src/network/sidetracks-graph.js'

// Two gardens inside a ring road, all within one tile of the road data.
const centre=[1820,-872],radius=60,tile=[9,-5],size=192
function local({lat,lon}){
  const a=6378137,e2=.00669438002290,k0=.9996,r=Math.PI/180,p=lat*r,l=(lon-9)*r
  const n=a/Math.sqrt(1-e2*Math.sin(p)**2),t=Math.tan(p)**2,ep=e2/(1-e2),c=ep*Math.cos(p)**2,A=Math.cos(p)*l
  const m=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+
    (15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-35*e2**3/3072*Math.sin(6*p))
  return [500000+k0*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*ep)*A**5/120)-456000,
    5428000-k0*(m+n*Math.tan(p)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*ep)*A**6/720))]
}
const cm=([x,z])=>[Math.round((x-tile[0]*size)*100),Math.round((z-tile[1]*size)*100)]
const near=([x,z])=>Math.hypot(x-centre[0],z-centre[1])<radius
const kinds=[
  ['lamps',t=>t.highway==='street_lamp'&&t['light:shape']==='spherical'&&t.support==='pole'],
  ['stands',t=>t.amenity==='bicycle_parking'&&t.bicycle_parking==='stands',t=>[+t.capacity||2]],
  ['grit',t=>t.amenity==='grit_bin'],
  ['baskets',t=>t.amenity==='waste_basket'],
  ['cabinets',t=>t.man_made==='street_cabinet'],
  ['columns',t=>t.advertising==='column']
]
const {elements}=JSON.parse(readFileSync(process.argv[2],'utf8')),result={tile,lawns:[]}
for(const [kind] of kinds)result[kind]=[]
for(const e of elements.sort((a,b)=>a.id-b.id)){
  const t=e.tags||{}
  if(e.type==='way'&&t.landuse==='grass'){
    const points=e.geometry.map(local)
    // The lawns in front of the houses are part of the road tiles already.
    if(points.every(p=>Math.hypot(p[0]-centre[0],p[1]-centre[1])<32))result.lawns.push(points.slice(0,-1).flatMap(cm))
  }
  // The station draws the furniture on the platforms.
  if(e.type!=='node'||!near(local(e))||getRailGraph().nearby(...local(e),5).length)continue
  for(const [kind,match,more] of kinds)if(match(t))result[kind].push([...cm(local(e)),...more?.(t)||[]])
}
if(result.lawns.length!==4||result.lamps.length<10)throw Error('Incomplete extract')
writeFileSync('src/data/karl-wilhelm-platz.json',JSON.stringify(result).replace(/,"/g,',\n"')+'\n')
for(const [key,rows] of Object.entries(result))console.log(key,rows.length)

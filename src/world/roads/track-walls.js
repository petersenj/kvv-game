import { S } from '../../rendering/geometry.js'
import { reliefDrop } from '../terrain/relief.js'

// A white brick wall starts at the northern end of the southbound platform at
// Ostendorfplatz, winds along its back edge and then lines the southbound track
// to the level crossing at Tulpenstraße. Reported on site, 2026-12-26; OSM only
// has the gabions at the southern end. The line follows the mapped platform
// (20 cm behind it) and the mapped rail (© OpenStreetMap contributors, ODbL 1.0)
// at 2.25 m. Thickness and height are estimates.
export const wallLine=[
  [573.37,3040.61],[573.06,3047.24],[573.74,3047.27],[573.37,3054.43],[572.74,3054.41],[572.29,3061.76],
  [571.46,3071.19],[569.91,3071.08],[569.51,3076.33],[570.98,3076.44],[570.38,3082.86],[568.22,3103.53],
  [567.91,3105.65],[567.66,3107.42],[565.19,3124.54],
  [564.38,3135.34],[562.89,3143.13],[561.28,3150.87],[559.5,3158.56],[557.52,3166.21],
  [555.39,3173.83],[553.15,3181.43],[550.8,3189],[548.34,3196.53],[545.78,3204.04],[543.15,3211.52],
  [540.46,3218.99],[537.69,3226.4],[534.75,3233.72],[531.61,3240.96],[528.31,3248.16],[524.92,3255.32],
  [521.42,3262.43],[517.83,3269.49],[514.14,3276.51],[510.37,3283.47],[506.49,3290.38],[502.54,3297.27],
  [498.56,3304.16],[494.58,3311.05],[490.6,3317.93],[486.62,3324.82],[482.64,3331.71],[478.65,3338.59],
  [474.67,3345.48],[470.69,3352.37],[466.71,3359.26],[462.72,3366.14],[458.74,3373.03],[454.76,3379.92],
  [450.77,3386.8],[446.79,3393.69],[442.81,3400.58],[438.83,3407.46],[434.84,3414.35],[430.86,3421.24],
  [426.88,3428.12],[422.9,3435.01],[418.91,3441.9],[414.93,3448.78],[410.95,3455.67],[406.97,3462.56],
  [402.99,3469.46],[399.03,3476.37],[395.12,3483.32],[391.29,3490.35],[387.71,3497.56],[384.55,3504.99],
  [381.9,3512.62],[379.74,3520.4],[378.04,3528.29],[376.87,3536.29]
]
export const wallHeight=3

// Two more walls of the same kind, reported on site on 2026-12-27. Both follow
// the back edge of the mapped platform (20 cm behind it). At Ettlingen Erbprinz
// this is the northbound platform, up to the crossing at Rastatter Straße. At
// Ettlingen Albgaubad the wall only leaves out the footpath that meets the
// southbound platform at a right angle.
export const erbprinzWall=[
  [393.23,6952.67],[389.84,6949.57],[376.1,6937.92],[376.76,6937.09],[369.79,6931.27],[369.36,6931.79],[342.77,6908.67],
  [334.7,6901.66],[326.62,6894.63]
]
export const albgaubadWalls=[[
  [1097.19,7386.82],[1116.55,7392.3],[1146.96,7399.33]
],[
  [1150.1,7400.04],[1177.43,7406.08]
]]
export const trackWalls=[wallLine,erbprinzWall,...albgaubadWalls]
const half=.12,size=192,piece=2,courses=20
const bricks=[0xf6f5f1,0xe6e4de,0xfaf9f6,0xeceae4]

// Mitre the corners around the shelters, so the wall keeps its thickness.
const normal=(a,b)=>{
  const l=Math.hypot(b[0]-a[0],b[1]-a[1])
  return [-(b[1]-a[1])/l,(b[0]-a[0])/l]
}
const walls=trackWalls.map(line=>{
  const parts=[]
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-x,v-z)/piece)
    for(let j=0;j<n;j++)parts.push([x+(u-x)*j/n,z+(v-z)*j/n])
  }
  parts.push(line.at(-1))
  return parts.map(([x,z],i)=>{
    const next=parts[i+1],prev=parts[i-1]
    const m=normal(prev||parts[i],prev?parts[i]:next),n=next?normal(parts[i],next):m
    const d=1+m[0]*n[0]+m[1]*n[1]
    return {x,z,nx:(m[0]+n[0])/d,nz:(m[1]+n[1])/d}
  })
})
const tiles=new Set(walls.flat().flatMap(({x,z})=>[-1,1].map(d=>Math.floor((x+d)/size)+','+Math.floor((z+d)/size))))

export function addTrackWalls({ix,iz,b}){
  if(tiles.has(ix+','+iz))for(const rows of walls)addWall({ix,iz,b},rows)
}

function addWall({ix,iz,b},rows){
  const at=(p,side,y)=>[p.x+side*p.nx-ix*size,y-reliefDrop(p.x,p.z),p.z+side*p.nz-iz*size]
  for(let i=1;i<rows.length;i++){
    const p=rows[i-1],q=rows[i]
    if(Math.floor((p.x+q.x)/2/size)!==ix||Math.floor((p.z+q.z)/2/size)!==iz)continue
    for(const side of [-half,half])for(let k=0;k<courses;k++){
      const low=k?wallHeight*k/courses:-.3,high=wallHeight*(k+1)/courses
      b.quad(at(p,side,low),at(q,side,low),at(q,side,high),at(p,side,high),bricks[(i*5+k*3)%bricks.length],S.matte)
    }
    const top=wallHeight+.07,rim=half+.05
    b.quad(at(p,-rim,top),at(q,-rim,top),at(q,rim,top),at(p,rim,top),0xe0ded7,S.matte)
    for(const side of [-rim,rim])b.quad(at(p,side,wallHeight-.01),at(q,side,wallHeight-.01),at(q,side,top),at(p,side,top),0xd5d2ca,S.matte)
    if(i===1||i===rows.length-1){
      const end=i===1?p:q
      b.quad(at(end,-half,-.3),at(end,half,-.3),at(end,half,top),at(end,-half,top),bricks[0],S.matte)
    }
  }
}

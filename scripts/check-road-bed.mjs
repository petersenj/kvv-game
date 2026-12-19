// Diagnostic only. Overlapping road levels can be intentional. Sample the
// two pavement colours from roads.js and compare against the original DGM
// and the rendered terrain triangles. Skip openings cut for tunnel portals.
import assert from 'node:assert/strict'
import {ShaderMaterial} from 'three'
import {Details} from '../src/world/scenery-atlas.js'
import {S} from '../src/rendering/geometry.js'
import {buildRoadTile} from '../src/world/roads/roads.js'
import {reliefTile} from '../src/world/terrain/relief.js'
import roads from '../src/data/roads-data.json' with {type:'json'}

// Decorative decals need a browser canvas and contain no road surfaces.
Details.prototype.finish=()=>{}
const mat={main:new ShaderMaterial(),shared:new Set()}
const samples=[[.33,.33],[.15,.7],[.7,.15],[.15,.15]]
const totals={tiles:0,withRoads:0,samples:0,before:0,after:0}
const remaining=[]

function inspect(road,land,grid){
  const vertices=land.attributes.position.array
  const indices=land.index.array
  const visible=new Uint8Array(2*97*97)
  for(let k=0;k<indices.length;k+=3){
    const first=indices[k],second=indices[k+1]
    if(second===first+97)visible[2*first]=1
    else visible[2*(first-1)+1]=1
  }
  const pos=road.attributes.position.array,tone=road.attributes.tone,index=road.index.array
  let before=0,after=0,count=0,worst=0
  for(let k=0;k<index.length;k+=3){
    const id=index[k]
    if(tone.getW(id)!==S.asphalt||![0x70,0x7c].includes(Math.round(tone.getX(id)*255)))continue
    for(const [a,b] of samples){
      const at=d=>pos[3*id+d]*a+pos[3*index[k+1]+d]*b+pos[3*index[k+2]+d]*(1-a-b)
      // Two metres per cell. The ground shader lowers the mesh by 12 mm.
      const u=at(0)/2,v=at(2)/2,y=at(1)+.012,i=Math.floor(u),j=Math.floor(v)
      if(i<0||j<0||i>=96||j>=96)continue
      const x=u-i,z=v-j,flip=x+z>1,cell=i+j*97
      if(!visible[2*cell+Number(flip)])continue
      const p=flip?cell+98:cell,q=cell+1,r=cell+97
      const l=flip?x+z-1:1-x-z,m=flip?1-z:x,n=flip?1-x:z
      const initial=-.05*(grid[p]*l+grid[q]*m+grid[r]*n)-y
      const actual=vertices[p*3+1]*l+vertices[q*3+1]*m+vertices[r*3+1]*n-y
      assert(actual<=initial+.001,'Unexpected rise under pavement')
      if(initial>0)before++
      if(actual>0)after++
      worst=Math.max(worst,actual)
      count++
    }
  }
  return {count,before,after,worst}
}

for(const key of Object.keys(roads)){
  const [i,j]=key.split(',').map(Number),grid=reliefTile(i,j)
  if(!grid)continue
  totals.tiles++
  const root=buildRoadTile(i,j,mat)
  const road=root.children.find(c=>c.material===mat.main)?.geometry
  const land=root.getObjectByName('OSM Landnutzung')?.geometry
  if(road&&land){
    const result=inspect(road,land,grid)
    if(result.count)totals.withRoads++
    totals.samples+=result.count
    totals.before+=result.before
    totals.after+=result.after
    if(result.after)remaining.push({key,...result})
  }
  root.traverse(o=>o.geometry?.dispose())
}
mat.main.dispose()
for(const m of mat.shared)m.dispose()
console.log(totals)
console.table(remaining.sort((a,b)=>b.after-a.after).slice(0,12))
assert(totals.samples>0&&totals.after<totals.before)

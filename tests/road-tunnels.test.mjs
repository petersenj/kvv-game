import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,Group,MeshBasicMaterial,Raycaster,Vector2,Vector3 } from 'three'
import { Batch } from '../src/rendering/geometry.js'
import { elevationNear } from '../src/track/gradients.js'
import { reliefDrop,reliefTile } from '../src/world/terrain/relief.js'
import { applyStreetGrade } from '../src/track/street-grades.js'
import { roadPoint } from '../src/world/traffic/traffic-roads.js'
import { deckSite,deckStreets } from '../src/world/roads/road-decks-layout.js'
import { fitUpperWalk } from '../src/world/roads/road-tunnels-walk.js'
import { roadTunnelCut } from '../src/world/roads/road-tunnels-cut.js'
import { ebertStairsCut } from '../src/world/roads/ebert-stairs.js'
import { crossingTags } from '../src/world/roads/road-tunnels-tags.js'
import { roadTunnels,crossingProfile,fitRoadEntrance,tileCrossings } from '../src/world/roads/road-tunnels-profile.js'
import { addRoadTunnels } from '../src/world/roads/road-tunnels.js'

test('Surveyed passages retain their positions, height signs and clearance under rails',()=>{
  assert.ok(roadTunnels.length>=323)
  let signs=0,lights=0,stations=0
  for(const t of roadTunnels){
    const tag=crossingTags(t.points),{rows,height}=crossingProfile(t)
    assert.ok(tag,'Unmatched tunnel at '+t.points[0])
    if(tag.limit){
      assert.ok(height>tag.limit+.2)
      signs++
    }
    if(tag.lit===1)lights++
    if(tag.stairs&4)stations++
    assert.equal(rows.length,t.points.length)
    for(const [i,p]of rows.entries()){
      assert.equal(p.x,t.points[i][0])
      assert.equal(p.z,t.points[i][1])
      assert.ok(Number.isFinite(p.x+p.z+p.s+p.y+p.nx+p.nz+height))
      const rail=11.5+elevationNear(p.x,p.z,0,0,2.1,Infinity)
      assert.ok(rail>p.y+height+.2,'Low rail cover at '+t.points[i])
      if(i){
        const q=rows[i-1]
        assert.ok(p.s>q.s&&Math.abs(p.y-q.y)<=(p.s-q.s)*.115+.0001)
      }
    }
  }
  assert.ok(signs>=44&&lights>=184&&stations>=47)
})

test('Exterior street profiles meet the portals in both directions across map tiles',()=>{
  let total=0,cars=0
  for(const t of roadTunnels){
    const {ends,rows}=crossingProfile(t)
    for(const [end,link]of ends.entries()){
      if(!link)continue
      const {ix,iz,reverse,kind,outside}=link
      const pts=outside.map(([x,z])=>new Vector2(x-ix*192,z-iz*192))
      if(reverse)pts.reverse()
      const path=[]
      for(const [i,p]of pts.entries()){
        if(i){
          const a=pts[i-1],n=Math.ceil(a.distanceTo(p)/2.15)
          for(let j=1;j<n;j++)path.push(a.clone().lerp(p,j/n))
        }
        path.push(p)
      }
      if(kind<=34){
        applyStreetGrade(link,path,kind,false)
        cars++
      }else for(const p of path)p.drop=reliefDrop(ix*192+p.x,iz*192+p.y)
      fitRoadEntrance({ix,iz},path,kind,link.width)
      const entry=path.at(-reverse)
      assert.ok(entry.roadTunnelEnd)
      assert.ok(Math.abs(entry.drop+rows.at(-end).y-11.3)<.03,'Street gap at '+outside[0])
      for(let j=1;j<path.length;j++){
        const p=path[j-1],q=path[j]
        if(!(p.fixedDrop||q.fixedDrop)||t.stairs&(1<<end))continue
        assert.ok(Math.abs(p.drop-q.drop)<=p.distanceTo(q)*(kind<=34?.18:.4)+.0001)
      }
      total++
    }
  }
  assert.ok(total>=505&&cars>=156)
})

test('Split OSM ways share the same floor at underground joins and forks',()=>{
  const junctions=new Map()
  let matches=0
  for(const t of roadTunnels){
    const {rows}=crossingProfile(t)
    for(const end of [0,1]){
      if(!(t.joined&(1<<end)))continue
      const {x,z,y}=rows.at(-end),key=x+','+z
      if(junctions.has(key)){
        assert.ok(Math.abs(junctions.get(key)-y)<.001,'Uneven joint at '+key)
        matches++
      }else junctions.set(key,y)
    }
  }
  assert.ok(matches>=24)
})

test('Both Karoline-Luise ramps reach the surface at the end of their mapped approaches',()=>{
  const ramps=[]
  for(const t of roadTunnels){
    const {ends,rows,height}=crossingProfile(t)
    for(const [end,link]of ends.entries()){
      if(!link?.ramp)continue
      assert.ok(rows.at(-end).y+height<11.3)
      assert.ok(Math.abs(link.rows.at(-1).y-11.30)<.01)
      ramps.push(Math.round(link.rows.at(-1).s))
      for(const [i,p]of link.rows.entries()){
        if(!i)continue
        const q=link.rows[i-1]
        assert.ok(p.y>=q.y&&p.y-q.y<(p.s-q.s)*.08)
      }
    }
  }
  assert.deepEqual(ramps.sort((a,b)=>a-b),[107,143])
})

test('Footways meet the raised deck at Büchenauer Straße on both sides',()=>{
  const ctx={ix:57,iz:-49},x=10977.0625-ctx.ix*192,z=-9219.375-ctx.iz*192
  const heights=[]
  const seen=new Set()
  for(const {street,raised}of deckStreets(ctx.ix,ctx.iz)){
    if(seen.has(street))continue
    seen.add(street)
    const path=street.path.map(p=>p.clone())
    const anchor=path.find(p=>p.x===x&&p.y===z)
    if(!anchor)continue
    if(raised)applyStreetGrade(ctx,path,street.kind-16,true)
    else{
      for(const p of path)p.drop=reliefDrop(ctx.ix*192+p.x,ctx.iz*192+p.y)
      fitUpperWalk(ctx,path,street.width)
    }
    heights.push(11.30-anchor.drop)
  }
  assert.equal(heights.length,2)
  assert.ok(Math.abs(heights[0]-heights[1])<.01)
})

test('Excavated stair landings keep the railway embankment beside the staircase',()=>{
  const tiles=new Set()
  for(const t of roadTunnels){
    for(const path of crossingProfile(t).approaches)for(const p of path){
      tiles.add(Math.floor(p.x/192)+','+Math.floor(p.z/192))
    }
  }
  let openings=0
  for(const name of tiles){
    const [ix,iz]=name.split(',').map(Number)
    const grid=reliefTile(ix,iz),origin={x:ix*192,y:11.3,z:iz*192}
    if(!grid)continue
    const mask=roadTunnelCut(grid,origin,97,null)
    if(!mask)continue
    // The stairs at Ebertstraße pave over the cells they remove beside the
    // rails; ebertstrasse.test.mjs checks that no gap remains there.
    const paved=ebertStairsCut(origin,97,null)
    for(let k=0;k<mask.length;k++){
      if(!mask[k]||paved?.[k])continue
      const i=k>>1,offset=(k&1?4:2)/3
      const x=origin.x+2*(i%97)+offset,z=origin.z+2*Math.floor(i/97)+offset
      const rail=11.50+elevationNear(x,z,0,0,1.52,Infinity)
      assert.ok(Math.abs(rail-11.30+reliefDrop(x,z))>.34,'Cut rail bed at '+x+','+z)
      openings++
    }
  }
  assert.ok(openings>10000)
})

test('Diedelsheimer Straße has a separate carriageway, sidewalks and ceiling below the intact embankment',()=>{
  const ix=105,iz=-19,root=new Group(),b=new Batch()
  root.position.set(ix*192,11.3,iz*192)
  const t=tileCrossings(ix,iz).find(t=>Math.hypot(t.points[0][0]-20306.8,t.points[0][1]+3580.55)<.15)
  assert.equal(t.limit,3)
  const {rows,height}=crossingProfile(t)
  const mask=roadTunnelCut(reliefTile(ix,iz),root.position,97,null)
  const removed=p=>{
    const x=(p.x-root.position.x)/2,z=(p.z-root.position.z)/2
    const i=Math.floor(x),k=Math.floor(z),j=x-i+z-k>1?1:0
    return mask[2*(k*97+i)+j]
  }
  assert.equal(removed(rows[1]),1)
  assert.equal(removed(rows.at(-2)),1)
  assert.equal(removed(rows[rows.length>>1]),0)
  const material=new MeshBasicMaterial({side:DoubleSide})
  addRoadTunnels({ix,iz,b,root})
  const mesh=b.mesh(material,root)
  root.updateMatrixWorld(true)
  for(const p of rows.slice(1,-1)){
    const car=roadPoint(p.x,p.z,p.nz,-p.nx)
    assert.ok(car.mapped&&Math.abs(car.height-p.y-.034)<.003)
    for(const d of [-3.7,-1.2,0,1.2,3.7]){
      const origin=new Vector3(p.x+d*p.nx,p.y+1.5,p.z+d*p.nz)
      const hit=dy=>new Raycaster(origin,new Vector3(0,dy,0)).intersectObject(mesh)[0]?.point.y
      assert.ok(Math.abs(hit(-1)-p.y-.034)<.022)
      assert.ok(Math.abs(hit(1)-p.y-height)<.07)
    }
  }
  mesh.geometry.dispose()
  material.dispose()
  const p=rows[rows.length>>1]
  assert.equal(roadPoint(p.x,p.z,p.nz,-p.nx).mapped,false)
})

test('Deck supports miss both lower channels at Büchenauer Straße',()=>{
  const t=roadTunnels.filter(t=>Math.hypot(t.points[0][0]-10982.76,t.points[0][1]+9223.3)<7)
  assert.equal(t.length,2)
  for(const row of t){
    const {rows}=crossingProfile(row)
    const ix=57,iz=-49,ox=ix*192,oz=iz*192
    const axis=rows.map(p=>({x:p.x-ox,y:p.z-oz}))
    const site=deckSite({ix,iz},axis,row.left,row.right)
    for(const p of rows)for(const d of [0,row.left,row.right]){
      assert.equal(site.open(p.x+p.nx*d-ox,p.z+p.nz*d-oz,.39),false)
    }
  }
})

test('All tunnel meshes are finite and assigned once to a streamed road batch',()=>{
  const owners=new Set(),mapped=new Set()
  let triangles=0
  for(const t of roadTunnels){
    const [x,z]=t.points[t.points.length>>1]
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const ix=Math.floor(x/192)+i,iz=Math.floor(z/192)+j
      const tile=ix+','+iz,list=tileCrossings(ix,iz)
      if(!list||owners.has(tile))continue
      owners.add(tile)
      for(const row of list){
        assert.ok(!mapped.has(row))
        mapped.add(row)
      }
      const b=new Batch()
      addRoadTunnels({ix,iz,b})
      assert.ok(b.p.every(Number.isFinite)&&b.attr.every(Number.isFinite))
      assert.ok(b.idx.every(i=>i>=0&&i*3<b.p.length))
      triangles+=b.idx.length/3
    }
  }
  assert.equal(mapped.size,roadTunnels.length)
  assert.ok(triangles>0&&triangles<350000)
})

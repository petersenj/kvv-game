import survey from '../../data/catenary-data.json' with {type:'json'}
import walls from '../../data/wall-anchors.json' with {type:'json'}
import wolfartsweier from '../../data/wolfartsweier-line.json' with {type:'json'}

// OSM way 291698157 lacks the electrified tag between two electrified
// sections. Match only its surveyed fragments in Ittersbach Industrie.
const ittersbach=new Set(survey.wireOverrides)
export function catenaryAtIttersbach(edge){return ittersbach.has(edge.id)}

// The surveyed assembly replaces only the schematic mast at this particular
// contact wire. Never switch off all the supports inside a station radius.
export const catenaryTile=128
export const gridKey=(i,j)=>i*65536+j
const tile=x=>Math.floor(x/catenaryTile)
const cell=x=>Math.floor(x/48)
let inventory

function add(map,key,object){
  let items=map.get(key)
  if(!items)map.set(key,items=[])
  items.push(object)
}

export function catenaryInventory(){
  if(inventory)return inventory
  const bins=new Map(),tiles=new Map()
  // Positive ID = OSM node, -1 = DOP20 read-off, 0 = fitted to the track.
  const posts=survey.masts.map(([x,z,h,form,base,source,flags=0],id)=>({
    id,x:x*.01,z:z*.01,height:h*.01,base:base*.01,source,form,flags,links:[]
  }))
  const spans=[]
  for(const row of survey.spans){
    // A single arm, transverse cable, steel portal or roof suspension.
    const mode=row[0]
    const a=mode===3?{x:row[1]*.01,z:row[2]*.01}:posts[row[1]]
    const b=mode===3?{x:row[3]*.01,z:row[4]*.01}:
      mode===0?{x:row[2]*.01,z:row[3]*.01}:posts[row[2]]
    const length=Math.hypot(b.x-a.x,b.z-a.z)
    const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    const drops=mode===0?[{d:length,x:b.x,z:b.z,high:!!row[4]}]:row.at(-1).map(code=>{
      const d=Math.abs(code)*.01
      return {d,x:a.x+dx*d,z:a.z+dz*d,high:code>0}
    })
    const link={mode,a,b,dx,dz,length,drops}
    a.links?.push(link)
    b.links?.push(link)
    spans.push(link)
    add(tiles,gridKey(tile((a.x+b.x)*.5),tile((a.z+b.z)*.5)),link)
    for(const {x,z}of drops)add(bins,gridKey(cell(x),cell(z)),{x,z,dx,dz})
  }
  // Between Ebertstraße and Kaiserplatz the wires hang from the houses, see
  // scripts/build-wall-anchors.mjs. The few masts stand on open squares.
  // Unlike the surveyed spans, these can cross the track at an angle. Bin
  // them with the track normal, so they replace the generic masts as well.
  for(const [ax,az,ah,am,bx,bz,bh,bm,yaw,rails] of walls.spans){
    const [a,b]=[[ax,az,ah,am],[bx,bz,bh,bm]].map(([x,z,h,mast])=>{
      const post={id:posts.length,x:x*.01,z:z*.01,height:h*.01,base:0,source:0,form:mast?3:5,flags:0,links:[]}
      posts.push(post)
      return post
    })
    const length=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    const drops=rails.map(d=>({d:d*.01,x:a.x+dx*d*.01,z:a.z+dz*d*.01,high:false}))
    const link={mode:4,a,b,dx,dz,length,drops}
    a.links.push(link);b.links.push(link);spans.push(link)
    add(tiles,gridKey(tile((a.x+b.x)*.5),tile((a.z+b.z)*.5)),link)
    for(const {x,z}of drops)add(bins,gridKey(cell(x),cell(z)),{x,z,dx:Math.cos(yaw*1e-4),dz:Math.sin(yaw*1e-4)})
  }
  // Line 2 to Wolfartsweier, see scripts/build-wolfartsweier-line.mjs.
  const first=posts.length
  for(const [x,z] of wolfartsweier.masts)
    posts.push({id:posts.length,x:x*.01,z:z*.01,height:7.3,base:0,source:-1,form:3,flags:0,links:[]})
  const connect=(mode,a,b,rails,yaw)=>{
    const length=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
    const drops=(rails||[length*100]).map(d=>({d:d*.01,x:a.x+dx*d*.01,z:a.z+dz*d*.01,high:false}))
    const link={mode,a,b,dx,dz,length,drops}
    a.links.push(link);b.links?.push(link);spans.push(link)
    add(tiles,gridKey(tile((a.x+b.x)*.5),tile((a.z+b.z)*.5)),link)
    for(const {x,z}of drops)add(bins,gridKey(cell(x),cell(z)),{x,z,dx:yaw===undefined?dx:Math.cos(yaw*1e-4),dz:yaw===undefined?dz:Math.sin(yaw*1e-4)})
  }
  for(const [mast,x,z] of wolfartsweier.arms)connect(0,posts[first+mast],{x:x*.01,z:z*.01})
  for(const [a,b,yaw,rails] of wolfartsweier.wires)connect(4,posts[first+a],posts[first+b],rails,yaw)
  for(const post of posts)add(tiles,gridKey(tile(post.x),tile(post.z)),post)
  inventory={bins,tiles,posts,spans}
  return inventory
}

export function catenaryCovered(x,z){
  const {bins}=catenaryInventory()
  for(let i=cell(x-27);i<=cell(x+27);i++)for(let j=cell(z-27);j<=cell(z+27);j++){
    const items=bins.get(gridKey(i,j))
    if(items)for(const p of items){
      const u=x-p.x,v=z-p.z
      if(Math.abs(u*p.dz-v*p.dx)<26&&Math.abs(u*p.dx+v*p.dz)<2.33)return true
    }
  }
  return false
}

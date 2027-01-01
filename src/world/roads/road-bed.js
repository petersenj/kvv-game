// The ground has a 2 m grid, while the asphalt follows an independent
// centimetre profile. Cut only the visible bank, never the height survey
// used by vehicles, portals, rail alignments and buildings.
const n=97,step=2
export function cutRoadBed(ctx,points,radius,elevated){
  const grid=ctx.ground
  if(!grid)return
  const bed=ctx.cover.bed??=new Map()
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(a.roadTunnelEnd||b.roadTunnelEnd||a.fixedDrop||b.fixedDrop)continue
    const l=a.lengthToNext
    if(l<.001)continue
    const u=(b.x-a.x)/l,v=(b.y-a.y)/l
    // Include the neighbours used by the two triangles at the kerb.
    const margin=radius+2.35
    const x0=Math.max(0,Math.ceil((Math.min(a.x,b.x)-margin)/step))
    const z0=Math.max(0,Math.ceil((Math.min(a.y,b.y)-margin)/step))
    const x1=Math.min(n-1,Math.floor((Math.max(a.x,b.x)+margin)/step))
    const z1=Math.min(n-1,Math.floor((Math.max(a.y,b.y)+margin)/step))
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const dx=x*step-a.x,dz=z*step-a.y
      const along=dx*u+dz*v,side=dz*u-dx*v
      const excess=Math.max(-along,along-l,0)
      if(excess*excess+side*side>margin*margin)continue
      const t=Math.max(0,Math.min(1,along/l))
      const cross=a.cross+(b.cross-a.cross)*t
      const grade=Math.max(-.22,Math.min(.22,(a.drop-b.drop)/l))
      const h=-a.drop+(a.drop-b.drop)*t+(along-t*l)*grade+side*cross
      const k=z*n+x
      const rise=-grid[k]*.05-h
      // An overlying embankment is a separate level. Leave real tunnels
      // and the land over their roofs to the surveyed cutting geometry.
      const limit=excess*excess+side*side<(radius+1.35)**2?3.65:1.8
      if(rise<.012||rise>limit||!Number.isFinite(h))continue
      // Only cut at a flyover where the independent upper surface agrees
      // with the deck. Never raise the lower carriageway or river below.
      if(elevated&&(grid.length<3*n*n||Math.abs(-grid[2*n*n+k]*.05-h)>.26))continue
      if(h<(bed.get(k)??Infinity))bed.set(k,h)
    }
  }
}

// Both copies of an edge vertex must agree even if the neighbouring road
// terminates just short of the boundary. Share only the perimeter. The
// geometry's lifetime is the lifetime of the streamed tile.
const edges=new WeakMap()
export function shapeRoadBed(geometry,material,origin,bed){
  const pos=geometry.attributes.position
  // Beside a walled cutting the drawn ground can already be lower.
  if(bed)for(const [i,h] of bed)if(h<pos.getY(i))pos.setY(i,h)
  let border=edges.get(material)
  if(!border)edges.set(material,border=new Map())
  const keys=[]
  function join(i){
    const key=(origin.x+pos.getX(i))*1048576+origin.z+pos.getZ(i)
    let row=border.get(key)
    if(!row)border.set(key,row=[])
    let h=pos.getY(i)
    for(const entry of row)h=Math.min(h,entry.pos.getY(entry.i))
    for(const entry of row){
      if(entry.pos.getY(entry.i)===h)continue
      entry.pos.setY(entry.i,h)
      entry.pos.needsUpdate=true
    }
    pos.setY(i,h)
    row.push({pos,i})
    keys.push(key)
  }
  for(let i=0;i<n;i++){
    join(i)
    join((n-1)*n+i)
    if(i>0&&i<n-1){join(i*n);join(i*n+n-1)}
  }
  geometry.addEventListener('dispose',()=>{
    for(const key of keys){
      const row=border.get(key).filter(item=>item.pos!==pos)
      if(row.length)border.set(key,row)
      else border.delete(key)
    }
  })
}

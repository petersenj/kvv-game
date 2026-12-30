import data from '../../data/street-rails.json' with {type:'json'}

// Stairs from an underpass up to the street, straight from OSM. See
// scripts/build-street-rails.py. Position, direction and step count are
// mapped. Without a mapped width the clear width is 2 m. The passage stays
// covered for the first metres, as measured in the LGL aerial photo.
const size=192,cover=2.2,plainWidth=2
export const coping=.2
export const stairwells=(data.stairs||[]).map(([id,steps,width,...path])=>{
  const points=[]
  for(let i=0,x=0,z=0;i<path.length;i+=2)
    points.push([(x+=path[i])/data.scale,(z+=path[i+1])/data.scale])
  const [x,z]=points[0],[u,v]=points.at(-1),length=Math.hypot(u-x,v-z)
  const well={id,steps,x,z,u,v,length,cover,dx:(u-x)/length,dz:(v-z)/length,half:(width/data.scale||plainWidth)/2}
  // Metres along the stairs from the axis of the passage, and to the right.
  well.at=(s,a)=>[x+well.dx*s-well.dz*a,z+well.dz*s+well.dx*a]
  // The ground ends below the middle of the coping.
  const rim=well.half+coping/2
  well.opening=[[cover-coping/2,-rim],[length,-rim],[length,rim],[cover-coping/2,rim]].map(p=>well.at(...p))
  return well
})

const tiles=new Map()
for(const well of stairwells){
  const x=well.opening.map(p=>p[0]),z=well.opening.map(p=>p[1])
  for(let i=Math.floor(Math.min(...x)/size);i<=Math.floor(Math.max(...x)/size);i++)
    for(let j=Math.floor(Math.min(...z)/size);j<=Math.floor(Math.max(...z)/size);j++){
      const key=i+','+j
      if(!tiles.has(key))tiles.set(key,[])
      tiles.get(key).push(well)
    }
}
export const tileStairwells=(ix,iz)=>tiles.get(ix+','+iz)

// The street survey also has these stairs, as a level footpath.
export function isStairwell(ix,iz,points){
  const a=points[0],b=points.at(-1)
  const near=(p,x,z)=>Math.hypot(ix*size+p.x-x,iz*size+p.y-z)<.3
  return !!tileStairwells(ix,iz)?.some(w=>
    near(a,w.x,w.z)&&near(b,w.u,w.v)||near(b,w.x,w.z)&&near(a,w.u,w.v))
}

// Where the stairs leave a passage: the chainage, the side and the well.
export function wallOpenings(row,rows){
  const found=[]
  for(const well of stairwells){
    if(well.x<row.x0-.3||well.x>row.x1+.3||well.z<row.z0-.3||well.z>row.z1+.3)continue
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i],l=Math.hypot(b.x-a.x,b.z-a.z)
      const u=(b.x-a.x)/l,v=(b.z-a.z)/l
      const s=(well.x-a.x)*u+(well.z-a.z)*v
      if(s<0||s>l||Math.abs((well.z-a.z)*u-(well.x-a.x)*v)>.3)continue
      const side=Math.sign(well.dx*a.nx+well.dz*a.nz)
      found.push({well,side,s:a.s+s,from:a.s+s-well.half,to:a.s+s+well.half,y:a.y+(b.y-a.y)*s/l})
      break
    }
  }
  return found
}

// Cut the openings out of the 2 m ground mesh along their exact outline.
// The triangles at the edge are split, so the ground beside the stairs and
// below the tracks stays closed. A point is [x, height, z, nx, ny, nz].
export function cutStairwells(ix,iz,vertices,normals,indices,bed){
  const wells=tileStairwells(ix,iz)
  if(!wells)return {vertices,normals,indices}
  const extra=[],extraNormals=[]
  const read=i=>[vertices[3*i],bed?.get(i)??vertices[3*i+1],vertices[3*i+2],
    normals[3*i],normals[3*i+1],normals[3*i+2]]
  let shapes=[]
  const kept=[]
  const outlines=wells.map(w=>w.opening.map(([x,z])=>[x-ix*size,z-iz*size]))
  const boxes=outlines.map(o=>[Math.min(...o.map(p=>p[0])),Math.max(...o.map(p=>p[0])),
    Math.min(...o.map(p=>p[1])),Math.max(...o.map(p=>p[1]))])
  for(let i=0;i<indices.length;i+=3){
    const t=[indices[i],indices[i+1],indices[i+2]]
    const x=t.map(k=>vertices[3*k]),z=t.map(k=>vertices[3*k+2])
    if(boxes.some(([x0,x1,z0,z1])=>Math.max(...x)>x0&&Math.min(...x)<x1&&Math.max(...z)>z0&&Math.min(...z)<z1))
      shapes.push(t.map(read))
    else kept.push(...t)
  }
  for(const outline of outlines)shapes=shapes.flatMap(shape=>subtract(shape,outline))
  const n=vertices.length/3
  for(const shape of shapes){
    const base=n+extra.length/3
    for(const p of shape){extra.push(p[0],p[1],p[2]);extraNormals.push(p[3],p[4],p[5])}
    for(let i=2;i<shape.length;i++)kept.push(base,base+i-1,base+i)
  }
  const join=(Type,a,b)=>{const all=new Type(a.length+b.length);all.set(a);all.set(b,a.length);return all}
  return {vertices:join(Float32Array,vertices,extra),normals:join(Int8Array,normals,extraNormals),indices:kept}
}

function area(shape){
  let sum=0
  for(let i=0;i<shape.length;i++){
    const p=shape[i],q=shape[(i+1)%shape.length]
    sum+=p[0]*q[2]-q[0]*p[2]
  }
  return Math.abs(sum/2)
}

// The parts of a convex shape outside a convex outline.
function subtract(shape,outline){
  const outside=[]
  let rest=shape
  for(let i=0;i<outline.length&&rest.length;i++){
    const [x,z]=outline[i],[u,v]=outline[(i+1)%outline.length]
    const side=p=>(u-x)*(p[2]-z)-(v-z)*(p[0]-x)
    const inner=[],outer=[]
    rest.forEach((p,j)=>{
      const q=rest[(j+1)%rest.length],a=side(p),b=side(q)
      ;(a>=0?inner:outer).push(p)
      if(a>=0!==b>=0){
        const t=a/(a-b),cut=p.map((value,k)=>value+(q[k]-value)*t)
        inner.push(cut);outer.push(cut)
      }
    })
    if(outer.length>2&&area(outer)>1e-6)outside.push(outer)
    rest=inner
  }
  // Nothing taken away: keep the triangle in one piece.
  return rest.length<3||area(rest)<1e-6?[shape]:outside
}

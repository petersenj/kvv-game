import { BufferAttribute,BufferGeometry,Mesh } from 'three'
import { Batch } from '../../rendering/geometry.js'

// Yards can contain thousands of sleepers in a single tile. Write the
// flat faces into reusable arrays, deriving one normal per quad. This
// avoids growing JS arrays and recomputing normals for each triangle.
let capacity=0,positions,normals,tones,indices
function grow(){
  const n=Math.max(8192,capacity*2)
  const copy=(Type,k,old)=>{
    const data=new Type(k*n)
    if(old)data.set(old)
    return data
  }
  positions=copy(Float32Array,3,positions)
  normals=copy(Int8Array,3,normals)
  tones=copy(Float32Array,4,tones)
  indices=copy(Uint32Array,1.5,indices)
  for(let i=capacity,j=capacity*1.5;i<n;i+=4){
    indices[j++]=i;indices[j++]=i+1;indices[j++]=i+2
    indices[j++]=i;indices[j++]=i+2;indices[j++]=i+3
  }
  capacity=n
}

// A synchronous tile build owns the scratch arrays until mesh() copies
// the used portion. Material and attributes match the shared scene batch.
export class RailBuffer extends Batch {
  constructor(x,z){
    super()
    this.x=x;this.z=z;this.count=0
  }
  quad(a,b,c,d,color,m=0){
    let i=this.count
    if(i===capacity)grow()
    const r=(color>>16)/255,g=((color>>8)&255)/255,blue=(color&255)/255
    let nx=0,ny=127,nz=0
    if(a[1]!==b[1]||a[1]!==d[1]){
      const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2]
      const x=d[0]-a[0],y=d[1]-a[1],z=d[2]-a[2]
      nx=v*z-w*y;ny=w*x-u*z;nz=u*y-v*x
      const k=127/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
      nx=Math.round(nx*k);ny=Math.round(ny*k);nz=Math.round(nz*k)
    }
    // Offset in double precision before converting to Float32. This
    // preserves separation of rail edges even 100 km from the origin.
    for(let j=0;j<4;j++,i++){
      const p=j===0?a:j===1?b:j===2?c:d
      positions[i*3]=p[0]-this.x;positions[i*3+1]=p[1];positions[i*3+2]=p[2]-this.z
      normals[i*3]=nx;normals[i*3+1]=ny;normals[i*3+2]=nz
      tones[i*4]=r;tones[i*4+1]=g;tones[i*4+2]=blue;tones[i*4+3]=m
    }
    this.count=i
  }
  // The posts and braces use the common Batch.box and four-sided Batch.bar.
  loft([a,b],color,m){
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      this.quad(a[i],a[j],b[j],b[i],color,m)
    }
  }
  fan(p,color,m){this.quad(p[0],p[1],p[2],p[3],color,m)}
  mesh(material,parent){
    const n=this.count,g=new BufferGeometry()
    g.setAttribute('position',new BufferAttribute(positions.slice(0,n*3),3))
    g.setAttribute('normal',new BufferAttribute(normals.slice(0,n*3),3,true))
    g.setAttribute('tone',new BufferAttribute(tones.slice(0,n*4),4))
    const index=n<65536?new Uint16Array(indices.subarray(0,n*1.5)):indices.slice(0,n*1.5)
    g.setIndex(new BufferAttribute(index,1))
    const mesh=new Mesh(g,material)
    parent.add(mesh)
    return mesh
  }
}

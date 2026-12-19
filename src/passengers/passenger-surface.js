import { tint } from '../rendering/geometry.js'

// Indexed patches keep a continuous normal and colour along each crease.
// All parts are baked once into the existing person or carriage buffers.
export const tau=Math.PI*2
export function surface(batch,rows,cols,point,wrap=true,material=0){
  let base=batch.p.length/3
  for(let j=0;j<rows;j++){
    for(let i=0;i<cols;i++){
      const [x,y,z,colour]=point(j,i,tau*i/cols)
      batch.vertex([x,y,z],colour,material)
      if(!j||(!wrap&&i===cols-1))continue
      const a=base+i,b=base+(i+1)%cols
      batch.idx.push(a-cols,b-cols,b,b,a,a-cols)
    }
    base+=cols
  }
}

// Parallel transport of a cross-section along a bent limb or a strand of
// hair. The optional fourth and fifth values are the two radii of the oval.
export function sweep(batch,path,colour,segments=6,axis=[0,0,1],material=0){
  let [u,v,w]=axis
  let l,m,n
  surface(batch,path.length,segments,(j,i,angle)=>{
    const [x,y,z,r,h=r,shade=1]=path[j]
    if(i===0){
      const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)]
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
      l=dy*w-dz*v;m=dz*u-dx*w;n=dx*v-dy*u
      const len=Math.hypot(l,m,n)
      if(len<1e-8){
        if(Math.abs(dy)<.001){l=-dz;m=0;n=dx}
        else {l=dy;m=-dx;n=0}
      }
      const inv=1/(Math.hypot(l,m,n)||1)
      l*=inv;m*=inv;n*=inv
      const norm=1/(Math.hypot(dx,dy,dz)||1)
      u=(m*dz-n*dy)*norm;v=(n*dx-l*dz)*norm;w=(l*dy-m*dx)*norm
    }
    const a=r*Math.cos(angle),b=h*Math.sin(angle)
    return [x+a*u+b*l,y+a*v+b*m,z+a*w+b*n,shade===1?colour:tint(colour,shade)]
  },true,material)
}

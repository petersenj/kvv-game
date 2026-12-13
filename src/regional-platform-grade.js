import { hasProfile,profileCuts,profileHeight } from './platform-profile.js'

// Keep the published height over the rail separate from the rise of
// the rail itself. Timetables and station maps use only the former.
export const riseAt=(p,x,z)=>p.grade?.rise(x,z)??0
export const slabHeight=(p,x,z)=>profileHeight(p,x,z)+riseAt(p,x,z)

// Each cut is applied to an already triangulated batch. This keeps holes
// for stairs intact. It also clips the coping, tactile strips and side wall
// at the same section boundaries as the deck, even along a curved edge.
function splitAt(batch,start,[nx,nz,d]) {
  const {p,idx,attr}=batch,end=idx.length
  const intersections=new Map(),stride=p.length/3
  const distance=i=>p[3*i]*nx+p[3*i+2]*nz-d
  const intersect=(a,b,da,db)=>{
    const key=Math.min(a,b)*stride+Math.max(a,b)
    if(intersections.has(key))return intersections.get(key)
    const t=da/(da-db),point=p.length/3
    for(let i=0;i<3;i++)p.push(p[a*3+i]+(p[b*3+i]-p[a*3+i])*t)
    // Every triangle in a platform slab has one colour and surface type.
    for(let i=0;i<4;i++)attr.push(attr[a*4+i])
    intersections.set(key,point)
    return point
  }
  const eps=1e-7
  for(let k=start;k<end;k+=3){
    const a=idx[k],b=idx[k+1],c=idx[k+2]
    const u=distance(a),v=distance(b),w=distance(c)
    if(Math.min(u,v,w)>=-eps||Math.max(u,v,w)<=eps)continue
    const ids=[a,b,c],offsets=[u,v,w],left=[],right=[]
    for(let j=0;j<3;j++){
      const q=(j+1)%3,x=offsets[j],y=offsets[q]
      if(x<=eps)left.push(ids[j])
      if(x>=-eps)right.push(ids[j])
      if((x< -eps&&y>eps)||(x>eps&&y< -eps)){
        const m=intersect(ids[j],ids[q],x,y)
        left.push(m)
        right.push(m)
      }
    }
    // Both clipped polygons retain the input winding.
    idx[k]=left[0];idx[k+1]=left[1];idx[k+2]=left[2]
    if(left.length===4)idx.push(left[0],left[2],left[3])
    idx.push(right[0],right[1],right[2])
    if(right.length===4)idx.push(right[0],right[2],right[3])
  }
}

export function gradePlatform(batch,platform,vertexStart,indexStart) {
  if(!hasProfile(platform)&&!platform.grade)return
  for(const cut of profileCuts(platform))splitAt(batch,indexStart,cut)
  // Split long triangles from the middle outwards. In a sequential sweep,
  // every new diagonal would be intersected by the very next cut.
  if(platform.grade){
    const {cuts}=platform.grade
    function divide(a,b){
      if(a>=b)return
      const m=(a+b)>>1
      splitAt(batch,indexStart,cuts[m])
      divide(a,m)
      divide(m+1,b)
    }
    divide(0,cuts.length)
  }
  const {p}=batch
  for(let i=vertexStart;i<p.length;i+=3){
    p[i+1]+=slabHeight(platform,p[i],p[i+2])-platform.height
  }
}

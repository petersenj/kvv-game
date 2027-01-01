import {reliefDrop,vehicleLayer} from '../terrain/relief.js'

// Keep a small spatial index of only the rendered carriageways. Terrain
// samples alone cannot identify the pavement beneath a wheel on a banked
// bend, or a road under a second road. The two triangles and the diagonal
// here are those of strip() in roads.js, including its mitered corners.
const blocks=new Map(),registrations=new WeakMap()
const cell=x=>Math.floor(x/8)
const key=(ix,iz)=>ix*65536+iz
const surface=11.334

// Signal poles are rigid and vertical. Their stored bearing points along
// the street. The pole itself is usually just beyond the kerb, so also
// test the traffic lane on its left for a bridge above another road.
export function signalDrop(x,z,angle){
  const dx=Math.cos(angle),dz=Math.sin(angle)
  const layer=Math.max(vehicleLayer(x,z,dx,dz),vehicleLayer(x+2.25*dz,z-2.25*dx,dx,dz))
  return reliefDrop(x,z,layer)
}

function registerTile(root){
  const keys=new Set()
  registrations.set(root,keys)
  // A road root may still have its tile parent at unload. The renderer
  // disposes each geometry even then, including during a complete reset.
  const attach=event=>{
    const geometry=event.child.geometry
    if(!geometry)return
    root.removeEventListener('childadded',attach)
    const release=()=>{
      geometry.removeEventListener('dispose',release)
      for(const id of keys){
        const row=blocks.get(id).filter(section=>section.keys!==keys)
        if(row.length)blocks.set(id,row)
        else blocks.delete(id)
      }
      registrations.delete(root)
    }
    geometry.addEventListener('dispose',release)
  }
  const child=root.children.find(c=>c.geometry)
  if(child)attach({child})
  else root.addEventListener('childadded',attach)
  return keys
}

function triangle(a,b,c){
  const u=b.x-a.x,v=b.z-a.z,p=c.x-a.x,q=c.z-a.z
  const det=u*q-v*p
  if(Math.abs(det)<.00001)return null
  const ux=q/det,uz=-p/det,vx=-v/det,vz=u/det
  const gx=(b.h-a.h)*ux+(c.h-a.h)*vx,gz=(b.h-a.h)*uz+(c.h-a.h)*vz
  return {x:a.x,z:a.z,h:a.h,ux,uz,vx,vz,gx,gz}
}

export function registerRoad(root,ix,iz,kind,points,width,elevated){
  if(kind<32||kind>34||points.length<2||width<=0)return
  const keys=registrations.get(root)||registerTile(root)
  const y=kind===34?11.331:surface
  const rim=(a,side)=>{
    const d=side+Math.sign(side)*(a.wide||0)
    return {x:ix*192+a.x+a.nx*d,z:iz*192+a.y+a.nz*d,h:y-(a.drop||0)+d*(a.cross||0)}
  }
  const radius=width*.5
  let left=rim(points[0],-radius),right=rim(points[0],radius)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
    if(len<.001)continue
    const p=rim(b,-radius),q=rim(b,radius)
    const x0=Math.min(left.x,right.x,p.x,q.x),x1=Math.max(left.x,right.x,p.x,q.x)
    const z0=Math.min(left.z,right.z,p.z,q.z),z1=Math.max(left.z,right.z,p.z,q.z)
    const section={keys,x0,x1,z0,z1,dx:dx/len,dz:dz/len,layer:elevated?2:1,
      a:triangle(left,right,p),b:triangle(p,right,q)}
    for(let u=cell(x0);u<=cell(x1);u++)for(let v=cell(z0);v<=cell(z1);v++){
      const id=key(u,v)
      let tile=blocks.get(id)
      if(!tile)blocks.set(id,tile=[])
      keys.add(id)
      tile.push(section)
    }
    left=p;right=q
  }
}

function inside(t,x,z){
  if(!t)return false
  const u=t.ux*(x-t.x)+t.uz*(z-t.z),v=t.vx*(x-t.x)+t.vz*(z-t.z)
  return u>=-1e-6&&v>=-1e-6&&u+v<=1.000001
}

// dx,dz point forward, so (-dz,dx) points to the right of a moving car.
// The terrain is the fallback during the first frame of a streamed tile.
export function roadPoint(x,z,dx,dz,out={}){
  const layer=vehicleLayer(x,z,dx,dz),bucket=blocks.get(key(cell(x),cell(z)))
  let best=Infinity,plane
  if(bucket)for(const r of bucket){
    if(x<r.x0||x>r.x1||z<r.z0||z>r.z1)continue
    const alignment=Math.abs(r.dx*dx+r.dz*dz)
    if(layer!==r.layer&&alignment<.73)continue
    const score=1-alignment+(layer===r.layer?0:.18)
    if(score>best)continue
    const t=inside(r.a,x,z)?r.a:inside(r.b,x,z)?r.b:null
    if(!t)continue
    plane=t
    best=score
    out.layer=r.layer
  }
  out.mapped=!!plane
  if(plane){
    out.height=plane.h+(x-plane.x)*plane.gx+(z-plane.z)*plane.gz
    out.slope=dx*plane.gx+dz*plane.gz
    out.bank=dx*plane.gz-dz*plane.gx
  }else{
    out.layer=layer
    out.height=surface-reliefDrop(x,z,layer)
    out.slope=out.bank=0
  }
  return out
}

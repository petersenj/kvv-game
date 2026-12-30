import * as T from 'three'
import { complete } from '../shared/steps.js'

// Shared indexed geometry for static parts. Each vertex carries a surface type,
// so rails, concrete, paint and lights can share a single draw call.
export const S = {
  matte:0, tile:1, wall:2, ceiling:3, steel:4, paint:5, glass:6, light:7, dark:8,
  tunnel:9, ballast:10, tactile:11, concrete:12, asphalt:13, bright:14, rubber:15, window:16,
  cab:17, lawn:18, body:19, reflection:20,
  // 21–23 are reserved for lit windows, vegetation and fountain spray.
  pavers:24,
  // 25–28 belong to the city tunnel. Cast is concrete with the marks of
  // upright formwork boards instead of panel joints.
  cast:29,
  sett:30
}
const rgb = new Map()
const color = c => {
  if (Array.isArray(c)) return c
  if (!rgb.has(c)) {
    const n = typeof c === 'number' ? c : parseInt(c.slice(1),16)
    rgb.set(c, [(n>>16)/255, ((n>>8)&255)/255, (n&255)/255])
  }
  return rgb.get(c)
}
export const tint = (c,k) => color(c).map(n=>n*k)
export const mix = (a,b,f) => a.map((n,i)=>n*(1-f)+b[i]*f)
const plus = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const mul = (a,t) => [a[0]*t,a[1]*t,a[2]*t]
const norm = v => mul(v,1/(Math.hypot(...v)||1))
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

export class Batch {
  constructor() {
    this.p = []; this.attr = []; this.idx = []
  }
  vertex(v,c,m) {
    this.p.push(...v)
    this.attr.push(...color(c), m)
  }
  quad(a,b,c,d,co,m=0) {
    const n = this.p.length/3
    this.vertex(a,co,m); this.vertex(b,co,m); this.vertex(c,co,m); this.vertex(d,co,m)
    this.idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  // Loft through a series of rings, smoothing the surfaces between them.
  loft(rings,c,m=0,loop=true) {
    const k = rings[0].length
    let i = this.p.length/3
    for (let j=0;j<rings.length;j++) {
      for (let l=0;l<k;l++) {
        this.vertex(rings[j][l],c,m)
        if (j && (loop || l+1<k)) {
          const a = i+l, b = i+(l+1)%k
          this.idx.push(a-k,b-k,b,b,a,a-k)
        }
      }
      i+=k
    }
  }
  fan(points,c,m=0) {
    const n=this.p.length/3
    for(const v of points) this.vertex(v,c,m)
    for(let i=1;i<points.length-1;i++) this.idx.push(n,n+i,n+i+1)
  }
  box(x,y,z,w,h,d,c,m=0) {
    const l=x-w*.5,r=x+w*.5,b=y-h*.5,t=y+h*.5,f=z-d*.5,k=z+d*.5
    this.quad([l,b,f],[l,t,f],[r,t,f],[r,b,f],c,m)
    this.quad([l,b,k],[r,b,k],[r,t,k],[l,t,k],c,m)
    this.quad([l,b,f],[l,b,k],[l,t,k],[l,t,f],c,m)
    this.quad([r,b,f],[r,t,f],[r,t,k],[r,b,k],c,m)
    this.quad([l,t,f],[l,t,k],[r,t,k],[r,t,f],c,m)
    this.quad([l,b,f],[r,b,f],[r,b,k],[l,b,k],c,m)
  }
  bar(a,b,r,c,m=0,k=8,r2=r) {
    const v=norm(plus(b,mul(a,-1)))
    const u=norm(cross(v,Math.abs(v[1])<.9?[0,1,0]:[1,0,0]))
    const w=cross(v,u), start=[],end=[]
    for(let i=0;i<k;i++) {
      const t=i*Math.PI*2/k
      const dir=plus(mul(u,Math.cos(t)),mul(w,Math.sin(t)))
      start.push(plus(a,mul(dir,r))); end.push(plus(b,mul(dir,r2)))
    }
    this.loft([start,end],c,m)
    this.fan(start.reverse(),c,m); this.fan(end,c,m)
  }
  sphere(x,y,z,w,h,d,c,m=0,k=10) {
    const rings = []
    for (let j=-3;j<=3;j++) {
      const a=j*(Math.PI-.015)/6
      const ring=[]
      for(let i=0;i<k;i++) {
        const t=i*2*Math.PI/k
        ring.push([x+w*Math.cos(t)*Math.cos(a),y+h*Math.sin(a),z+d*Math.sin(t)*Math.cos(a)])
      }
      rings.push(ring)
    }
    this.loft(rings,c,m)
  }
  // Small-radius corners on a rectangular face, e.g. headlight housing.
  panel(x,y,z,w,h,r,c,m=0,side=false) {
    const pts=[]
    for(let i=0;i<4;i++) for (let j=0;j<=4;j++) {
      const angle=(i+j/4)*Math.PI/2
      const u=(i===0||i===3?1:-1)*(w/2-r)+Math.cos(angle)*r
      const v=(i<2?1:-1)*(h/2-r)+Math.sin(angle)*r
      pts.push([x+(side?0:u),y+v,z+(side?u:0)])
    }
    this.fan(pts,c,m)
  }
  mesh(material,parent) {return complete(this.meshSteps(material,parent))}
  *meshSteps(material,parent) {
    if (!this.p.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('tone',new T.Float32BufferAttribute(this.attr,4))
    g.setIndex(this.idx)
    yield
    g.computeVertexNormals()
    const result = new T.Mesh(g,material)
    parent.add(result)
    return result
  }
}

// Reproducible station details, independent of which camera sees them first.
export function random(seed=12) {
  let n=seed
  return () => (n = (n*16807)%2147483647) / 2147483647
}
// The browser rasterises a canvas when the texture is uploaded. Large detailed
// sheets are drawn in software instead, where flush() does it in portions.
export const flush=p=>{p.getImageData(0,0,1,1)}
export function canvas(w,h,draw,software=false) {
  const cv=document.createElement('canvas')
  cv.width=w; cv.height=h
  const p=cv.getContext('2d',software?{willReadFrequently:true}:undefined)
  draw(p,w,h)
  if(software)flush(p)
  const map=new T.CanvasTexture(cv)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export function decal(group,tex,pos,w,h,yaw=Math.PI,pitch=0,alpha=true) {
  const mat = new T.MeshBasicMaterial({map:tex,transparent:alpha,depthWrite:!alpha,side:T.DoubleSide})
  const mesh = new T.Mesh(new T.PlaneGeometry(w,h),mat)
  mesh.position.set(...pos)
  mesh.rotation.set(pitch,yaw,0,'YXZ')
  group.add(mesh)
  return mesh
}
export function glow(parent,tex,pos,w,h,color,opacity=.6) {
  const mat=new T.SpriteMaterial({map:tex,color,blending:T.AdditiveBlending,opacity,transparent:true,depthWrite:false})
  const lamp=new T.Sprite(mat)
  lamp.position.set(...pos); lamp.scale.set(w,h,1)
  parent.add(lamp)
  return lamp
}
export function place(group,track,s,x=0,y=0) {
  const f=track.frame(s)
  group.position.set(f.x+x*f.c,f.y+y,f.z+x*f.b)
  group.rotation.set(Math.atan(track.grade(s)),-f.a,0,'YXZ')
  return group
}

export function dispose(root,shared=new Set()) {
  const seen=new Set(shared)
  root.traverse(obj=>{
    if(obj.isInstancedMesh)obj.dispose()
    for (const a of [obj.geometry,obj.material,obj.material?.map]) {
      if (!a || seen.has(a)) continue
      seen.add(a); a.dispose()
    }
  })
  root.removeFromParent()
}

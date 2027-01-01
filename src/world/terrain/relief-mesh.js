import * as T from 'three'
import { tunnels } from '../tunnels/line-tunnels-path.js'
import { tunnelGrade } from '../tunnels/line-tunnels-grade.js'
import { shapeRoadBed } from '../roads/road-bed.js'
import { roadTunnelCut } from '../roads/road-tunnels-cut.js'
import { cutStairwells } from '../roads/underpass-stairs-layout.js'
import { reliefTile } from './relief.js'
import { carveCutting,coverDeck,hasCutting } from '../tunnels/walled-cuttings.js'
import { elevationNear,weinwegUnderpass } from '../../track/gradients.js'

// A long triangle in the OSM map can span an entire valley. Rasterise
// land use onto one half-metre mask per tile and drape it on the DGM.
// This keeps arbitrary polygon holes, river islands and rendering order
// without subdividing every multi-kilometre cadastral edge.
const edge=384,scale=edge/192
// The mapped width of a river can exceed the opening of a bridge. Water does
// not climb the walls beside it: paint them like the bank, where the shader
// shows stone on a steep slope. The limit is a rise of 55 cm per metre.
const WATER=25,bank=[0x6a/255,0x76/255,0x4f/255],steep=(.55*40)**2
function dryWalls(pixels,grid,n){
  const walls=[]
  const dry=i=>{
    for(let c=0;c<3;c++)pixels[4*i+c]=Math.round(255*bank[c])
    pixels[4*i+3]=0
  }
  for(let z=0;z<edge;z++)for(let x=0;x<edge;x++){
    const k=4*(z*edge+x)
    if(pixels[k+3]!==WATER)continue
    const u=(x+.5)/4,v=(z+.5)/4,j=Math.floor(u),l=Math.floor(v),i=l*n+j,upper=u-j+v-l>1
    const dx=upper?grid[i+n+1]-grid[i+n]:grid[i+1]-grid[i]
    const dz=upper?grid[i+n+1]-grid[i+1]:grid[i+n]-grid[i]
    if(dx*dx+dz*dz<=steep)continue
    walls.push(k/4)
  }
  walls.forEach(dry)
  // A ledge above a wall keeps a puddle of up to 100 m² that the river cannot reach.
  const seen=new Uint8Array(walls.length?edge*edge:0)
  const next=i=>[i%edge?i-1:-1,i%edge<edge-1?i+1:-1,i-edge,i+edge]
  for(const wall of walls)for(const start of next(wall)){
    if(start<0||start>=edge*edge||seen[start]||pixels[4*start+3]!==WATER)continue
    const pool=[start]
    let open=false
    seen[start]=1
    for(const i of pool){
      const x=i%edge,z=Math.floor(i/edge)
      if(!x||!z||x===edge-1||z===edge-1)open=true
      for(const j of next(i))if(j>=0&&j<edge*edge&&!seen[j]&&pixels[4*j+3]===WATER){seen[j]=1;pool.push(j)}
    }
    if(!open&&pool.length<=100*scale*scale)pool.forEach(dry)
  }
}
function covers(batch,grid){
  const pixels=new Uint8Array(edge*edge*4),values=new Uint32Array(pixels.buffer)
  const {p,idx,attr}=batch
  const paint=new Uint8Array(4),packed=new Uint32Array(paint.buffer)
  let prev=-1
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3,k=idx[i]*4
    const h=p[a+1]
    if(prev!==k){
      prev=k
      for(let j=0;j<3;j++)paint[j]=Math.round(255*attr[k+j])
      paint[3]=h===.013?25:h===0?0:h===.004?3:h===.008?7:h<.0033?2:attr[k+3]
    }
    const color=packed[0]
    const x0=p[a]*scale,z0=p[a+2]*scale,x1=p[b]*scale,z1=p[b+2]*scale,x2=p[c]*scale,z2=p[c+2]*scale
    const lo=Math.max(0,Math.ceil(Math.min(z0,z1,z2)-.5))
    const hi=Math.min(edge,Math.ceil(Math.max(z0,z1,z2)-.5))
    for(let r=lo;r<hi;r++){
      const v=r+.5
      let left=Infinity,right=-Infinity
      if((z0>v)!==(z1>v))left=right=x0+(x1-x0)*(v-z0)/(z1-z0)
      if((z1>v)!==(z2>v)){
        const u=x1+(x2-x1)*(v-z1)/(z2-z1)
        left=Math.min(left,u);right=Math.max(right,u)
      }
      if((z2>v)!==(z0>v)){
        const u=x2+(x0-x2)*(v-z2)/(z0-z2)
        left=Math.min(left,u);right=Math.max(right,u)
      }
      const start=Math.max(0,Math.ceil(left-.5)),end=Math.min(edge,Math.ceil(right-.5))
      if(end>start)values.fill(color,r*edge+start,r*edge+end)
    }
  }
  dryWalls(pixels,grid,97)
  const map=new T.DataTexture(pixels,edge,edge,T.RGBAFormat)
  map.name='Flussufer und Uferwege'
  map.needsUpdate=true
  return map
}

// A DGM only records the top surface. Where the ground rises across a
// portal it would otherwise form a solid wall in the opening. Index only
// tiles containing a bore and cut only triangles passing through its
// clear space. Roads, trees, buildings and high terrain remain untouched.
const bores=new Map()
for(const tube of tunnels)for(let i=1;i<tube.frames.length;i++){
  const a=tube.frames[i-1],b=tube.frames[i],r=tube.half+2.5
  const x0=Math.min(a.x,b.x)-r,x1=Math.max(a.x,b.x)+r
  const z0=Math.min(a.z,b.z)-r,z1=Math.max(a.z,b.z)+r
  for(let ix=Math.floor(x0/192);ix<=Math.floor(x1/192);ix++){
    for(let iz=Math.floor(z0/192);iz<=Math.floor(z1/192);iz++){
      const key=ix*65536+iz
      if(!bores.has(key))bores.set(key,[])
      bores.get(key).push({tube,a,b,x0,z0,x1,z1})
    }
  }
}

// Carve the open approaches without changing the independent road survey.
const approachTiles=new WeakMap()
function approachGrid(grid,ix,iz){
  if(grid&&hasCutting(ix,iz)){
    if(!approachTiles.has(grid))approachTiles.set(grid,carveCutting(grid,ix,iz))
    return approachTiles.get(grid)
  }
  if(!grid||ix<13||ix>16||iz< -2||iz> -1)return grid
  if(approachTiles.has(grid))return approachTiles.get(grid)
  const result=grid.slice(),{x:ox,z:oz,dx,dz,length,approach}=weinwegUnderpass
  for(let j=0;j<97;j++)for(let i=0;i<97;i++){
    const x=ix*192+2*i-ox,z=iz*192+2*j-oz
    const along=x*dx+z*dz,cross=z*dx-x*dz
    if(along< -approach||along>length+approach||along>=0&&along<=length||Math.abs(cross)>17)continue
    const h=elevationNear(ox+along*dx,oz+along*dz,dx,dz,9,NaN)
    if(!Number.isFinite(h))continue
    const floor=11.5+h-.23+Math.max(0,Math.abs(cross)-5.8)*.8
    const k=j*97+i
    result[k]=Math.max(result[k],Math.ceil((11.3-floor)/.05))
  }
  approachTiles.set(grid,result)
  return result
}

function boreCut(grid,origin,n){
  const list=bores.get(origin.x/192*65536+origin.z/192)
  if(!list)return null
  const cut=new Uint8Array((n-1)*n*2)
  for(const {tube,a,b,x0,z0,x1,z1}of list){
    const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)
    const u=dx/l,v=dz/l,half=tube.half+.14
    const grade=tunnelGrade(tube)
    const base=11.5-origin.y+grade((a.s+b.s)*.5)
    const low=base-.18,high=base+tube.height+.13
    const right=Math.min(n-2,Math.floor((x1-origin.x)/2))
    const bottom=Math.min(n-2,Math.floor((z1-origin.z)/2))
    const left=Math.max(0,Math.floor((x0-origin.x)/2))
    const top=Math.max(0,Math.floor((z0-origin.z)/2))
    for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
      const i=z*n+x
      const p=origin.x+2*x-a.x,q=origin.z+2*z-a.z
      const h0=-grid[i]*.05,h1=-grid[i+1]*.05,h2=-grid[i+n]*.05,h3=-grid[i+n+1]*.05
      const along=p*u+q*v,side=q*u-p*v
      for(let j=0;j<2;j++){
        if(cut[2*i+j])continue
        const h=j?h3:h0
        if(Math.max(h,h1,h2)<low||Math.min(h,h1,h2)>high)continue
        const s=along+j*2*(u+v),c=side+j*2*(u-v)
        if(Math.max(s,along+2*u,along+2*v)<-.04||Math.min(s,along+2*u,along+2*v)>l+.04)continue
        if(Math.max(c,side+2*u,side-2*v)<-half||Math.min(c,side+2*u,side-2*v)>half)continue
        cut[2*i+j]=1
      }
    }
  }
  return cut
}

// The land cover writes no depth. Seen from outside a deep cutting, its
// floor would therefore show through the land in front of it. Lay down the
// depth of the nearby ground first, before the far terrain fades in.
const depthOnly=new WeakMap()
function nearDepth(geometry,mat){
  if(!depthOnly.has(mat)){
    const {uHead,uGroundRange}=mat.uniforms
    depthOnly.set(mat,new T.ShaderMaterial({
      uniforms:{uHead,uGroundRange},side:T.DoubleSide,transparent:true,colorWrite:false,forceSinglePass:true,
      vertexShader:`
        varying vec2 vPlace;
        void main(){
          vec4 p=modelMatrix*vec4(position.x,position.y-.06,position.z,1.);
          vPlace=p.xz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 vPlace;
        uniform vec3 uHead;
        uniform vec2 uGroundRange;
        void main(){
          if(length(vPlace-uHead.xz)>.39*uGroundRange.y-14.)discard;
          gl_FragColor=vec4(1.);
        }`
    }))
  }
  // Share the buffers, but not the geometry: tiles dispose of every mesh.
  const shared=new T.BufferGeometry()
  shared.setAttribute('position',geometry.attributes.position)
  shared.setIndex(geometry.index)
  const mesh=new T.Mesh(shared,depthOnly.get(mat))
  mesh.name='Cutting depth'
  mesh.renderOrder=-3
  return mesh
}

export function drape(batch,grid,mat,root){
  const n=97,indices=[],vertices=new Float32Array(n*n*3)
  // Share the slope on both sides of each 192 m border. A central
  // difference covers 4 m horizontally, one grid unit equals 5 cm.
  const ix=root.position.x/192,iz=root.position.z/192
  grid=approachGrid(grid,ix,iz)
  const tex=covers(batch,grid)
  const west=approachGrid(reliefTile(ix-1,iz),ix-1,iz),east=approachGrid(reliefTile(ix+1,iz),ix+1,iz)
  const north=approachGrid(reliefTile(ix,iz-1),ix,iz-1),south=approachGrid(reliefTile(ix,iz+1),ix,iz+1)
  coverDeck(tex.image.data,edge,ix,iz)
  const normals=new Int8Array(vertices.length)
  const cut=roadTunnelCut(grid,root.position,n,boreCut(grid,root.position,n))
  for(let z=0,i=0;z<n;z++)for(let x=0;x<n;x++,i++){
    vertices[i*3]=2*x
    vertices[i*3+1]=-grid[i]*.05
    vertices[i*3+2]=2*z
    const dx=(x<n-1?grid[i+1]:east?.[z*n+1]??grid[i])-(x?grid[i-1]:west?.[z*n+n-2]??grid[i])
    const dz=(z<n-1?grid[i+n]:south?.[n+x]??grid[i])-(z?grid[i-n]:north?.[(n-2)*n+x]??grid[i])
    const scale=127/Math.sqrt(6400+dx*dx+dz*dz)
    normals[i*3]=Math.round(scale*dx)
    normals[i*3+1]=Math.round(scale*80)
    normals[i*3+2]=Math.round(scale*dz)
    if(z<n-1&&x<n-1){
      if(!cut?.[2*i])indices.push(i,i+n,i+1)
      if(!cut?.[2*i+1])indices.push(i+1,i+n,i+n+1)
    }
  }
  const geometry=new T.BufferGeometry()
  const ground=cutStairwells(ix,iz,vertices,normals,indices,batch.bed)
  geometry.setAttribute('position',new T.BufferAttribute(ground.vertices,3))
  geometry.setAttribute('normal',new T.BufferAttribute(ground.normals,3,true))
  geometry.setIndex(ground.indices)
  shapeRoadBed(geometry,mat,root.position,batch.bed)
  const mesh=new T.Mesh(geometry,mat)
  root.add(mesh)
  if(hasCutting(ix,iz)||(ix=== -9||ix=== -8)&&iz>=-22&&iz<=-10)root.add(nearDepth(geometry,mat))
  geometry.addEventListener('dispose',()=>{
    if(mat.uniforms.uCover.value===tex)mat.uniforms.uCover.value=null
    tex.dispose()
  })
  return {mesh,tex}
}


import * as T from 'three'
import { S } from '../rendering/geometry.js'
import { platformLevel,hasRegionalPlatforms } from '../stations/regional/regional-platforms-data.js'
import { toPlan } from '../stations/hbf/plaza-survey.js'
import { plazaOutline,plazaSurface } from '../stations/hbf/plaza-platforms.js'
import { reliefDrop } from '../world/terrain/relief.js'

// Local 16.7 cm occupancy grid. Rasterise only the selected station when a
// walk is requested. Track coordinates and train movement stay untouched.
// East and forward in this grid mean right of and along the leading cab.
const scale=6
function grid(width,height,zero){
  const mid=width/2
  return {
    width,height,mid,zero,
    iAt(u,v){
      const i=Math.round(u*scale+mid),j=Math.round(v*scale+zero)
      return i>=0&&i<width&&j>=0&&j<height?j*width+i:-1
    },
    uAt:i=>(i%width-mid)/scale,
    vAt:i=>(Math.floor(i/width)-zero)/scale,
    pad:[1,-1,width,-width,width+1,width-1,1-width,-1-width],
    cardinals:[1,-1,width,-width]
  }
}
const platformGrid=grid(264,960,576),neighborhoodGrid=grid(1200,1200,600)
const flooring=new Set([S.tile,S.concrete,S.asphalt,S.pavers,S.sett,S.tactile,25])

// At the forecourt the slabs and the track paving meet at the ends. They
// share the same material. Use the actual island outline to keep them apart.
function clipForecourt(grid,ground,f,level,ref){
  const {uAt,vAt}=grid
  const ring=plazaOutline(ref)
  const [x,y]=toPlan([f.x,f.z])
  const [a,b]=toPlan([f.x+f.c,f.z+f.b])
  const c=a-x,s=b-y
  for(let i=0;i<ground.length;i++){
    if(ground[i]<-.3)continue
    const u=x+c*uAt(i)+s*vAt(i),v=y+s*uAt(i)-c*vAt(i)
    let inside=false
    for(let j=0,k=ring.length-1;j<ring.length;k=j++){
      const p=ring[j],q=ring[k]
      if((p[0]>u)!==(q[0]>u)&&v<(q[1]-p[1])*(u-p[0])/(q[0]-p[0])+p[1])inside=!inside
    }
    const h=inside?plazaSurface(u,v):null
    ground[i]=h==null?-10:11.5+h-level
  }
}

function raster(grid,mesh,frame,level,ground,solid,sidewalk=false,deck=null,neighborhood=false){
  if(!mesh.isMesh||mesh.isInstancedMesh||!mesh.geometry.index)return
  const {width,height,mid,zero}=grid
  const attr=mesh.geometry.attributes
  if(!attr.position||!attr.tone&&sidewalk)return
  const {position,tone}=attr,indices=mesh.geometry.index.array
  const xyz=new Float32Array(position.count*3)
  const p=new T.Vector3()
  for(let i=0,j=0;i<position.count;i++,j+=3){
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
    const dx=p.x-frame.x,dz=p.z-frame.z
    xyz[j]=(dx*frame.c+dz*frame.b)*scale+mid
    xyz[j+1]=(dx*frame.b-dz*frame.c)*scale+zero
    xyz[j+2]=p.y-level
  }
  // Graded platforms have one floor pass over their pavement triangles.
  // In the second pass test obstacles against that floor at each grid cell.
  const obstacles=deck===true,ranges=Array.isArray(deck)?deck:null,street=deck==='street'
  const blocks=(i,y)=>{
    const surface=ground[i]>(neighborhood?-9:-1)?ground[i]:0
    return y>surface+.19&&y<surface+1.92
  }
  function line(x,y,r,s,from,to,lo,hi){
    const steps=Math.ceil(Math.max(Math.abs(r-x),Math.abs(s-y)))||1
    for(let i=0;i<=steps;i++){
      const u=Math.round(x+(r-x)*i/steps),v=Math.round(y+(s-y)*i/steps)
      if(u<=0||u>=width-1||v<=0||v>=height-1)continue
      const cell=v*width+u
      if(obstacles){
        const h=from+(to-from)*i/steps
        // A completely vertical pole can project to a single grid cell.
        const foot=ground[cell]>(neighborhood?-9:-1)?ground[cell]:0
        if(neighborhood){
          if(lo>=foot+1.92||hi<=foot+.19)continue
        }else if(!blocks(cell,h)&&!(steps===1&&Math.min(from,to)<foot+1.92&&Math.max(from,to)>foot+.19))continue
      }
      solid[cell]=1
    }
  }
  const last=Math.min(indices.length,mesh.geometry.drawRange.count)
  let range=0
  for(let k=0;k<last;k+=3){
    if(ranges){
      while(range<ranges.length&&k>=ranges[range][1])range++
      if(range===ranges.length)break
      k=Math.max(k,ranges[range][0])
    }
    const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3
    const h=xyz[a+2],j=xyz[b+2],l=xyz[c+2]
    const lo=Math.min(h,j,l),hi=Math.max(h,j,l)
    if(!neighborhood&&(deck?lo>2.91||hi< -1:lo>1.92||hi<-.29))continue
    const x=xyz[a],y=xyz[a+1],u=xyz[b],v=xyz[b+1],r=xyz[c],s=xyz[c+1]
    const left=Math.max(2,Math.ceil(Math.min(x,u,r))),right=Math.min(width-3,Math.floor(Math.max(x,u,r)))
    const top=Math.max(2,Math.ceil(Math.min(y,v,s))),bottom=Math.min(height-3,Math.floor(Math.max(y,v,s)))
    if(left>=width||top>=height||right<0||bottom<0)continue
    const det=(u-x)*(s-y)-(r-x)*(v-y)
    const material=tone?.getW(indices[k])
    // At a kerbside stop the footpath belongs to the street mesh. Select
    // only its pavement, excluding the lower layer beneath the carriageway.
    const floor=street?flooring.has(material)&&hi-lo<.5:ranges||(!obstacles&&!sidewalk&&
      hi<.131&&lo>-.291&&hi-lo<.103&&flooring.has(material))
    const block=!street&&(obstacles||(!ranges&&hi>.19))
    if(!floor&&!block)continue
    if(block){
      line(x,y,u,v,h,j,lo,hi);line(x,y,r,s,h,l,lo,hi);line(u,v,r,s,j,l,lo,hi)
    }
    if(Math.abs(det)<.01)continue
    for(let iy=top;iy<=bottom;iy++)for(let ix=left;ix<=right;ix++){
      const t=((ix-x)*(s-y)-(iy-y)*(r-x))/det
      const w=((iy-y)*(u-x)-(ix-x)*(v-y))/det
      if(t<-.00001||w<-.00001||t+w>1.00001)continue
      const i=iy*width+ix
      const elevation=h+t*(j-h)+w*(l-h)
      if(block){
        if(!obstacles||blocks(i,elevation))solid[i]=1
      }else if(street){
        if(Math.abs(elevation-ground[i])<.3)ground[i]=elevation
      }else if(ground)ground[i]=Math.max(ground[i],elevation)
    }
  }
}

// Look down the door line. A place immediately behind a glazed shelter may
// be walkable, but it is a poor first view. Test a fan towards the front
// and the first doors. A partially obscured tram is still a valid fallback.
function viewPenalty(grid,x,z,side,solid){
  const {iAt}=grid
  const u=x*side
  function blocked(a,b){
    const end=side*a
    const n=Math.ceil(Math.max(Math.abs(end-u),Math.abs(b-z))*scale)
    const dx=(end-u)/n,dz=(b-z)/n
    for(let i=1;i<n;i++){
      if(solid[iAt(u+dx*i,z+dz*i)])return true
    }
    return false
  }
  let cost=0
  if(blocked(.05,.4))cost+=3.8
  if(blocked(.97,.25))cost+=2.2
  if(blocked(1.22,-5.7))cost+=2.6
  if(blocked(1.26,-14.5))cost+=1.9
  if(blocked(1.26,-24))cost+=.9
  if(blocked(2.17,-10))cost+=1.4
  return cost
}

// Prefer a clear spot beside the cab, in the same connected area as the
// door line. A post, bench or narrow island should never spawn the camera
// inside a model or on a neighbouring platform.
function selectArea(grid,ground,solid,side,minimum=-.3){
  const {width,iAt,uAt,vAt,pad,cardinals}=grid
  const valid=new Uint8Array(ground.length)
  const queue=new Int32Array(ground.length)
  let pick=-1,best=Infinity,count=0
  for(let i=width+2;i<ground.length-width-2;i++){
    if(ground[i]<minimum||solid[i])continue
    let clear=true
    for(const delta of pad){
      if(solid[i+delta]||Math.abs(ground[i+delta]-ground[i])>.15){clear=false;break}
    }
    if(clear)valid[i]=1
  }
  let label=1,selected=0
  const area=new Uint32Array(ground.length)
  for(let start=0;start<valid.length;start++){
    if(!valid[start]||area[start])continue
    label++
    let size=1,nearest=-1,score=Infinity,doors=0
    queue[0]=start;area[start]=label
    for(let k=0;k<size;k++){
      const i=queue[k],x=uAt(i)*side,z=vAt(i)
      if(x>1.52&&x<6&&z>-34&&z<-3)doors++
      if(x>1.54&&x<=9.4&&z>-42&&z<32){
        const cost=Math.abs(x-3.42)*1.45+Math.abs(z-5.8)*.46
        if(cost<score){
          const err=cost+viewPenalty(grid,x,z,side,solid)
          if(err<score){score=err;nearest=i}
        }
      }
      for(const delta of cardinals){
        const j=i+delta
        if(area[j]||!valid[j]||Math.abs(ground[j]-ground[i])>.126)continue
        queue[size++]=j;area[j]=label
      }
    }
    if(nearest<0||size<12)continue
    score+=2.5/Math.sqrt(size/100)+13/(1+doors/50)
    if(score<best){best=score;pick=nearest;selected=label;count=size}
  }
  if(pick===-1)return null
  return {x:uAt(pick),z:vAt(pick),area:count/(scale*scale),
    height(x,z){
      const i=iAt(x,z)
      return area[i]===selected?ground[i]:null
    }}
}

export function walkSurface(world,sim){
  const {here:stop,track}=sim,hall=world.halls.get(sim.current)
  if(!hall||stop.technical)return
  const frame=track.frame(sim.s)
  const level=hasRegionalPlatforms(stop)?platformLevel(track,stop):
    track.height(stop.pos)+(hall.userData.platformY??.375)
  const neighborhood=stop.id==='k17'
  const grid=neighborhood?neighborhoodGrid:platformGrid
  const {width,height,mid,zero,uAt,vAt}=grid
  const ground=new Float32Array(width*height).fill(-10)
  const solid=new Uint8Array(width*height)
  const streets=[]
  if(neighborhood){
    for(let j=2;j<height-2;j++)for(let i=2;i<width-2;i++){
      const u=(i-mid)/scale,v=(j-zero)/scale
      const x=frame.x+frame.c*u+frame.b*v,z=frame.z+frame.b*u-frame.c*v
      ground[j*width+i]=11.288-reliefDrop(x,z)-level
    }
    for(const tile of world.streets.values()){
      if(Math.hypot(tile.userData.x-frame.x,tile.userData.z-frame.z)>278)continue
      tile.updateWorldMatrix(true,true)
      const roads=tile.children[0]
      if(roads)roads.traverseVisible(mesh=>{
        if(mesh.isMesh&&(mesh.userData.footways||world.mat&&mesh.material===world.mat.main)){
          streets.push(mesh)
          raster(grid,mesh,frame,level,ground,solid,false,'street',true)
        }
      })
    }
  }
  if(hall.userData.kerbside&&!neighborhood){
    for(const tile of world.streets.values()){
      if(Math.hypot(tile.userData.x-frame.x,tile.userData.z-frame.z)>213)continue
      const roads=tile.children[0]
      if(!roads)continue
      roads.updateWorldMatrix(true,true)
      // Real kerbs can slope and have no fixed world height. Collect the
      // marked pavement triangles first, then test poles at the local level.
      roads.traverseVisible(mesh=>{
        const paths=mesh.userData.footways
        if(paths)raster(grid,mesh,frame,level,ground,solid,true,paths)
      })
      roads.traverseVisible(mesh=>raster(grid,mesh,frame,level,ground,solid,true,true))
    }
    // Limit the visit to the waiting area on the correct side.
    for(let i=0;i<ground.length;i++){
      const x=uAt(i)*sim.platformSide,z=vAt(i)
      if(x<2.1||x>9.6||z<-40||z>15)ground[i]=-10
    }
  }
  const marker=hall.userData.marker,shown=marker?.visible
  if(marker)marker.visible=true
  hall.updateWorldMatrix(true,true)
  const pavement=hall.children.find(mesh=>mesh.userData.deckRanges)
  if(pavement)raster(grid,pavement,frame,level,ground,solid,false,pavement.userData.deckRanges,neighborhood)
  hall.traverseVisible(mesh=>raster(grid,mesh,frame,level,ground,solid,false,!!pavement||neighborhood,neighborhood))
  if(marker)marker.visible=shown
  if(stop.id==='k89')clipForecourt(grid,ground,frame,level,stop.railRef)
  if(neighborhood){
    for(const mesh of streets)raster(grid,mesh,frame,level,ground,solid,false,true,true)
    for(const tile of world.streets.values()){
      if(Math.hypot(tile.userData.x-frame.x,tile.userData.z-frame.z)>278)continue
      for(const block of tile.userData.blocks||[]){
        block.traverseVisible(mesh=>raster(grid,mesh,frame,level,ground,solid,false,true,true))
      }
    }
  }
  // The catenary and signal posts are separate objects from the station
  // floor. They still occupy space on the island in the walking view.
  // Rail beds in the route sections are not pedestrian barriers. Their
  // foundations can extend above the surveyed ground beside the tracks.
  const sections=neighborhood?[]:(world.sections?.values()||[])
  for(const group of [world.catenary,world.railSignals,world.adjacent,...sections]){
    if(!group?.visible)continue
    group.updateWorldMatrix(true,true)
    group.traverseVisible(mesh=>{
      if(!mesh.geometry)return
      if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
      const sphere=mesh.geometry.boundingSphere
      const center=sphere.center.clone().applyMatrix4(mesh.matrixWorld)
      if(Math.hypot(center.x-frame.x,center.z-frame.z)>sphere.radius+(neighborhood?142:105))return
      raster(grid,mesh,frame,level,pavement||neighborhood?ground:null,solid,false,!!pavement||neighborhood,neighborhood)
    })
  }
  const surface=selectArea(grid,ground,solid,sim.platformSide,neighborhood?-9:pavement||hall.userData.kerbside?-1:-.3)
  return surface&&{...surface,level,frame}
}

import * as T from 'three'
import { S,tint } from '../../rendering/geometry.js'
import { reliefDrop } from '../../world/terrain/relief.js'
import {StationBatch} from './depot-buildings-finish.js'
import { facadeStyle,addFronts } from './depot-buildings-fronts.js'
import data from '../../data/depot-buildings-data.json' with {type:'json'}
import durlach from '../../data/depot-buildings-durlach.json' with {type:'json'}

// LoD2 meshes are in centimetres relative to their 192 m tile. An official
// building can replace several OSM outlines, sometimes in adjacent tiles.
const size=192
// Karlsruhe-Durlach is in the city mesh, outside the regional OSM outline
// archive. Same cm format, LGL BW LoD2_32_459_5426_2_bw DEBW_511G0000NnI
// and OSM way 33354672 (three mapped entrances). Keep its two neighbours.
const tiles={...data.tiles,'24,1':[...(data.tiles['24,1']||[]),durlach]}
export function suppressCityStationBuilding(o){
  return o.ix===24 && o.iz===1 && o.style===3 && o.seed===34 &&
    Math.abs(o.x-4694.03)<.1 && Math.abs(o.z-203.12)<.1
}
export function hasStationBuildings(ix,iz){
  return !!tiles[ix+','+iz]
}

export function suppressStationBuilding(ix,iz,height,coords){
  const list=data.suppress[ix+','+iz]
  if(!list)return false
  for(const [dm,outline] of list){
    if(height!==dm/10 || coords.length!==outline.length)continue
    let i=0
    while(i<coords.length && coords[i]===outline[i]/20)i++
    if(i===coords.length)return true
  }
  return false
}

const below=(p,d)=>[p[0],p[1]-d,p[2]]

function addRoof(batch,m,points,style){
  const {roofs,eaves}=m
  for(let i=0;i<roofs.length;i+=3){
    const a=points[roofs[i]],b=points[roofs[i+1]],c=points[roofs[i+2]]
    const level=Math.max(a[1],b[1],c[1])-Math.min(a[1],b[1],c[1])<.075
    const color=level?style.flat:style.roof
    batch.surface([a,b,c],color,level?4:3)
  }

  // Join offset edges at the measured corners. Keep the end cap short
  // where several roof sections meet, as on the wings at Baden-Baden.
  const segments=[],normals=new Map()
  for(let i=0;i<eaves.length;i+=3){
    const ai=eaves[i],bi=eaves[i+1],a=points[ai],b=points[bi]
    const len=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(len<.08)continue
    const x=(a[2]-b[2])/len,z=(b[0]-a[0])/len
    const slope=eaves[i+2]/100
    const flat=Math.abs(slope)<.075 && Math.abs(a[1]-b[1])<.075
    const width=Math.max(.035,Math.min(m.clearance/100-2.25,flat?.135:style.overhang))
    segments.push({ai,bi,x,z,slope,flat,width})
    for(const id of [ai,bi]){
      const n=normals.get(id)||[0,0]
      n[0]+=x;n[1]+=z
      normals.set(id,n)
    }
  }
  for(const {ai,bi,x,z,slope,flat,width} of segments){
    const a=points[ai],b=points[bi]
    const offset=id=>{
      const [u,v]=normals.get(id),p=points[id],dot=u*x+v*z
      const k=dot>.2?Math.min(1/dot,1.8/Math.hypot(u,v)):0
      return [p[0]+width*(k?u*k:x),p[1]+width*slope,p[2]+width*(k?v*k:z)]
    }
    const l=offset(ai),r=offset(bi)
    batch.quad(a,b,r,l,flat?style.flat:style.roof,S.concrete)
    batch.quad(l,r,below(r,.13),below(l,.13),style.gutter,S.steel)
    batch.quad(below(l,.13),below(r,.13),below(b,.13),below(a,.13),tint(style.frame,.6))
    if(!flat && slope<-.14){
      batch.bar(below(l,.12),below(r,.12),.065,style.gutter,S.steel,5)
    }
  }
}

export function buildStationBuildings(ix,iz,mat){
  const root=new T.Group()
  root.position.set(ix*size,11.3,iz*size)
  const models=tiles[ix+','+iz]||[]
  root.userData.stationBuildings=models.length
  for(const m of models){
    const building=new T.Group(),batch=new StationBatch()
    root.add(building)
    const points=[],style=facadeStyle(m)
    const {vertices,walls}=m
    for(let i=0;i<vertices.length;i+=3){
      points.push([vertices[i]/100,vertices[i+1]/100,vertices[i+2]/100])
    }
    // Keep windows, signs and clocks in the surveyed building's own
    // coordinates. Extend the plinth down to its lowest ground contact.
    const corners=points.filter(p=>p[1]<.3)
    const check=corners.length?corners:points
    const drops=check.map(p=>reliefDrop(ix*size+p[0],iz*size+p[2])).sort((a,b)=>a-b)
    const entrance=drops[Math.floor(drops.length*.42)]||0
    building.position.y=-entrance
    const base=entrance-drops.at(-1)-.2
    const cladding=style.key==='w233827347'?0:
      style.kind==='brick'||style.key==='w101930414'?1:['arcade','pointed'].includes(style.kind)?2:0
    for(let i=0;i<walls.length;i+=3){
      const face=[points[walls[i]],points[walls[i+1]],points[walls[i+2]]]
      batch.surface(face,style.wall,cladding)
      // Retain every original LoD2 vertex. Only the below-ground skirt
      // may extend lower than the building's measured plinth.
      for(let j=0;j<3;j++){
        const a=face[j],b=face[(j+1)%3]
        if(a[1]>.15||b[1]>.15||Math.hypot(a[0]-b[0],a[2]-b[2])<.01)continue
        batch.quad(a,b,[b[0],base,b[2]],[a[0],base,a[2]],style.wall,S.concrete)
      }
    }
    addRoof(batch,m,points,style)
    addFronts(batch,building,m,points,style)
    batch.assemble(mat,building)
  }
  return root
}

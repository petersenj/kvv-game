import * as T from 'three'
import { S } from './geometry.js'
import { roadDrop } from '../world/terrain/relief.js'

// Bake nearby lamps into a ground irradiance map, keeping the aggregate
// direction for vertical surfaces. The map follows the camera in 1 m steps.
// Mesh data are scanned only once, when a streamed tile first becomes visible.
const size=448,step=1,extent=size*step
const sources=new WeakMap()
const point=new T.Vector3()

function extract(mesh,platform){
  const geo=mesh.geometry
  const known=sources.get(geo)
  if(known)return known
  const {position,tone}=geo.attributes, result=[]
  sources.set(geo,result)
  if(!position || !tone || !geo.index)return result
  const p=position.array,t=tone.array,tri=geo.index.array
  const emissive=i=>t[4*i+3]===S.light && t[4*i]>.8 && t[4*i+1]>.76 && t[4*i+2]>.63
  // Integrate the projected luminous area. Each segment of a curved canopy
  // contributes at its own position regardless of the mesh subdivision.
  for(let i=0;i<tri.length;i+=3){
    if(!emissive(tri[i]))continue
    const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3
    const y=(p[a+1]+p[b+1]+p[c+1])/3
    // Platform meshes are station-local. Road meshes already contain
    // the local terrain offset, which may be negative or hundreds of m.
    if(platform&&y<2.16)continue
    const area=.5*((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))
    if(area<.006 || area>2.3)continue
    const x=(p[a]+p[b]+p[c])/3,z=(p[a+2]+p[b+2]+p[c+2])/3
    // The street lamp loft emits from two identically wound caps. The
    // platform's box geometry contributes only on the downward-facing side.
    result.push({x,y:y-.055,z,area})
  }
  return result
}

// Shop windows illuminate the neighbouring pavement. Retail bays are
// identified by the same per-polygon flag as in city-facades.js.
function storefronts(mesh){
  const geo=mesh.geometry
  const known=sources.get(geo)
  if(known)return known
  const {position,detail}=geo.attributes, result=[]
  sources.set(geo,result)
  const p=position.array,d=detail.array,bases=geo.attributes.foundationY?.array
  for(let i=0;i<position.count;){
    const row=d[4*i+3],salt=d[4*i]
    if(row<128){i++;continue}
    const start=i
    const base=bases?.[i]??0
    let j=i,longest=0,bottom=Infinity
    while(i<position.count && d[4*i]===salt && d[4*i+3]===row){
      const dx=p[3*i]-p[3*start],dz=p[3*i+2]-p[3*start+2]
      bottom=Math.min(bottom,p[3*i+1])
      if(dx*dx+dz*dz>longest){j=i;longest=dx*dx+dz*dz}
      i++
    }
    if(bottom-base>.51 || longest<3 || longest>4900)continue
    const n=Math.ceil(Math.sqrt(longest)/4.3)
    for(let k=0;k<n;k++){
      const along=(k+.5)/n
      const x=p[3*start]+(p[3*j]-p[3*start])*along
      const z=p[3*start+2]+(p[3*j+2]-p[3*start+2])*along
      result.push({x,y:base+2.86,z,power:.253})
    }
  }
  return result
}

export function createLamps(){
  const energy=new Float32Array(size*size*4)
  const data=new Uint8Array(size*size*4)
  const map=new T.DataTexture(data,size,size,T.RGBAFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  // Fixed-point ground level at 1/64 m resolution. Decoding the two
  // channels is linear, so filtering across a byte boundary stays exact.
  const weightedFloor=new Float32Array(size*size)
  const levels=new Uint8Array(size*size*2)
  const floorMap=new T.DataTexture(levels,size,size,T.RGFormat)
  floorMap.magFilter=floorMap.minFilter=T.LinearFilter
  const cursor=new T.Vector2(Infinity,Infinity)
  let previous
  function store(x,y,z,power,floor){
    const h=Math.max(2.6,Math.min(12,y-floor)),radius=h*2.9
    const ix=Math.floor(x/step),iz=Math.floor(z/step)
    const cells=Math.ceil(radius/step)
    if(ix<-cells || ix>=size+cells || iz<-cells || iz>=size+cells)return
    const energyScale=Math.abs(power)
    const invR2=1/(radius*radius)
    for(let k=Math.max(0,iz-cells);k<=Math.min(size-1,iz+cells);k++){
      const dz=z-(k+.5)*step
      for(let j=Math.max(0,ix-cells);j<=Math.min(size-1,ix+cells);j++){
        const dx=x-(j+.5)*step
        const d2=dx*dx+dz*dz,falloff=1-d2*invR2
        if(falloff<0)continue
        const energyHere=energyScale*falloff*falloff/(1+d2/(h*h))
        const slot=(k*size+j)*4
        energy[slot+(power<0?1:0)]+=energyHere
        weightedFloor[k*size+j]+=floor*energyHere
        energy[slot+2]+=dx/h*energyHere
        energy[slot+3]+=dz/h*energyHere
      }
    }
  }
  return function prepare(scene,mat){
    const {uniforms}=mat
    const x=-scene.position.x,z=-scene.position.z
    const first=scene.children.find(o=>o.userData.x!==undefined)?.id
    if(first!==previous || Math.abs(cursor.x-x)>30 || Math.abs(cursor.y-z)>30){
      previous=first
      cursor.set(Math.round(x/step)*step,Math.round(z/step)*step)
      const x0=cursor.x-extent/2,z0=cursor.y-extent/2
      energy.fill(0)
      weightedFloor.fill(0)
      for(const root of scene.children){
        const {x:tx,z:tz,marker,plaza}=root.userData
        const platform=!!marker || plaza===true
        if(!root.visible || (!platform && (tx===undefined ||
          Math.abs(tx-cursor.x)>extent/2+118 || Math.abs(tz-cursor.y)>extent/2+118)))continue
        if(platform && root.userData.underground)continue
        root.traverseVisible(mesh=>{
          if(!mesh.isMesh || mesh.isInstancedMesh)return
          // The forecourt also owns moving trams. Only bake the fixed
          // platform fixtures and the adjoining customer centre.
          if(plaza && mesh.parent!==root && !mesh.parent.userData.plazaKvv)return
          const city=!!mesh.geometry.attributes.detail
          if(!city && mesh.material!==mat.main)return
          const lamps=city?storefronts(mesh):extract(mesh,platform)
          if(!lamps.length)return
          mesh.updateWorldMatrix(true,false)
          for(const s of lamps){
            point.set(s.x,s.y,s.z).applyMatrix4(mesh.matrixWorld).sub(scene.position)
            const floor=city?point.y-2.86:platform?root.position.y-.2:11.3-roadDrop(point.x,point.z)
            const h=point.y-floor
            if(h<1.95||h>15)continue
            const power=city?s.power:platform?-Math.min(.39,s.area*1.59):Math.min(.25,s.area*(h>7?3.05:2.515))
            store(point.x-x0,point.y,point.z-z0,power,floor)
          }
        })
      }
      for(let i=0;i<energy.length;i+=4){
        const exposure=255/(1+.53*(energy[i]+energy[i+1]))
        data[i]=Math.min(255,energy[i]*exposure)
        data[i+1]=Math.min(255,energy[i+1]*exposure)
        const norm=70/Math.max(.001,energy[i]+energy[i+1])
        data[i+2]=Math.min(255,Math.max(0,128+energy[i+2]*norm))
        data[i+3]=Math.min(255,Math.max(0,128+energy[i+3]*norm))
        const sum=energy[i]+energy[i+1]
        const code=sum>0?Math.round((weightedFloor[i/4]/sum+64)*64):0
        levels[i/2]=code>>8
        levels[i/2+1]=code&255
      }
      map.needsUpdate=floorMap.needsUpdate=true
    }
    uniforms.uLamps.value=map
    uniforms.uLampFloor.value=floorMap
    uniforms.uLampGrid.value.set(cursor.x-extent/2,cursor.y-extent/2)
  }
}

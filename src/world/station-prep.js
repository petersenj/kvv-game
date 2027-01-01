import * as T from 'three'
import {complete} from '../shared/steps.js'
import {dispose} from '../rendering/geometry.js'

// Building a station or a city tile and handing it to the graphics card used
// to stop the train for up to half a second as it came into range. Start a
// little earlier, out of sight, and spend only a few milliseconds per frame.
export const budget=4
const maps=['map','alphaMap']

// Everything the first picture of a station would otherwise upload at once.
export function uploads(group,shared=new Set()){
  const textures=new Set(),geometries=new Set()
  group.traverse(object=>{
    for(const material of [object.material].flat())for(const key of maps)
      if(material?.[key])textures.add(material[key])
    for(const {value} of Object.values(object.material?.uniforms||{}))if(value?.isCanvasTexture&&!value.userData.painting)textures.add(value)
    if(object.isMesh)geometries.add(object.geometry)
  })
  return {textures:[...textures].filter(texture=>!shared.has(texture)),geometries:[...geometries]}
}

// The square in front of the station is either a stop of this service or
// scenery. A stop still being prepared replaces the scenery later, but must
// not hold it up once it is due, nor discard what has been built of it.
export const wantsPlaza=(prep,due,hall)=>due||prep.has('plaza')||!prep.has(hall)

export function createStationPrep(renderer,shared,{now=()=>performance.now()}={}){
  const jobs=new Map(),scene=new T.Scene(),camera=new T.Camera()
  const target=new T.WebGLRenderTarget(1,1),material=new T.MeshBasicMaterial()
  function upload(geometry){
    const mesh=new T.Mesh(geometry,material),previous=renderer.getRenderTarget()
    mesh.frustumCulled=false
    scene.add(mesh)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(previous)
    scene.remove(mesh)
  }
  function drop(key){
    const job=jobs.get(key)
    jobs.delete(key)
    if(job?.group)dispose(job.group,shared)
    else job?.steps.return?.()
  }
  // One texture or geometry per frame. The graphics card works on it after
  // the call returns, so its cost does not show up in the time measured here.
  function* prepare(job){
    job.group=yield* job.steps
    yield
    // The first update paints the departures and poses the passengers.
    job.first(job.group)
    const {textures,geometries}=uploads(job.group,shared)
    for(const texture of textures){
      yield true
      renderer.initTexture(texture)
    }
    for(const geometry of geometries){
      yield true
      upload(geometry)
    }
  }
  // Ask for a station on every frame it is wanted. Returns the finished group
  // once it is due, and nothing while it is still being prepared.
  function request(key,due,make,{first=()=>{},owner=null,later=false}={}){
    let job=jobs.get(key)
    if(job&&job.owner!==owner){drop(key);job=null}
    if(due){
      if(!job)return complete(make())
      jobs.delete(key)
      return job.group||complete(job.steps)
    }
    if(!job){
      job={owner,later,steps:make(),first,group:null}
      job.work=prepare(job)
      jobs.set(key,job)
    }
    job.wanted=true
    job.first=first
  }
  // Call once per frame after all requests.
  function advance(){
    for(const [key,job] of jobs){
      if(!job.wanted)drop(key)
      job.wanted=false
    }
    const until=now()+budget
    // Stations take turns before the city tiles in the distance.
    const open=[...jobs.values()].filter(job=>!job.done).sort((a,b)=>a.later-b.later)
    for(const job of open){
      while(now()<until){
        const {done,value}=job.work.next()
        job.done=done
        if(value===true||done)return
      }
      return
    }
  }
  function reset(){for(const key of [...jobs.keys()])drop(key)}
  return {request,advance,reset,has:key=>jobs.has(key),get waiting(){return [...jobs.values()].filter(job=>!job.done).length}}
}

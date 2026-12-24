import {Group} from 'three'
import {Batch,S,dispose,place} from '../../rendering/geometry.js'
import {makeService} from '../../network/network.js'
import {Track} from '../../track/track.js'
import {buildSection} from '../../track/track-mesh.js'

// A train on the surface tracks passes an open ramp without using it.
// Build the same cutting and portal from a short tunnel service. The road
// tiles already leave an opening there for every route.
const inside=44,range=420
const portals={
  mu:{ids:['eu','mu'],name:'Tunnelrampe Mühlburger Tor'},
  go:{ids:['du','go'],name:'Tunnelrampe Gottesauer Platz'}
}
const surveys=new Map()
function survey(site){
  if(surveys.has(site))return surveys.get(site)
  const service=makeService(portals[site].ids,'S5')
  service.branches=[]
  const track=new Track(service),[ramp]=service.ramps
  track.begin=ramp.mouth-inside
  track.finish=ramp.outer
  const {x,z}=track.frame(ramp.mouth),result={track,ramp,x,z}
  surveys.set(site,result)
  return result
}

export const usesRamp=(track,site)=>track.route.ramps.some(r=>r.site===site)

export function buildStreetPortal(site,mat){
  const {track}=survey(site),root=new Group()
  root.name=portals[site].name
  for(let s=Math.floor(track.begin/48)*48;s<track.finish;s+=48)root.add(buildSection(track,s,mat))
  // Close the short stub where the tunnel would continue below the street.
  const end=place(new Group(),track,Math.ceil(track.begin)+1),b=new Batch()
  b.box(-1.875,2.7,0,9.2,6.4,.1,0x030405,S.tunnel)
  b.mesh(mat.main,end)
  root.add(end)
  return root
}

export function streamStreetPortals(world,f){
  const {scene,mat,track,streetPortals}=world
  for(const site of Object.keys(portals)){
    const needed=(f.level??f.y)>=7&&!usesRamp(track,site)
    const {x,z}=needed?survey(site):{}
    const distance=needed?Math.hypot(x-f.x,z-f.z):Infinity
    const portal=streetPortals.get(site)
    if(distance<range&&!portal){
      const root=buildStreetPortal(site,mat)
      streetPortals.set(site,root)
      scene.add(root)
    }else if(portal&&distance>range+60){
      dispose(portal,mat.shared)
      streetPortals.delete(site)
    }
  }
}

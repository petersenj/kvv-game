import data from '../../data/rail-signals-data.json' with {type:'json'}
import levelCrossings from '../../data/level-crossings.json' with {type:'json'}
import { hasRegionalPlatforms } from '../../stations/regional/regional-platforms-data.js'
import { stopBoardSources,stopTarget } from '../../simulation/boarding.js'
import { tramGroundBoard,tramGroundBoardPole,tramStopBoards,tramWallBoard,wallBoards,wallBracket } from '../../data/tram-stop-boards.js'

// One tile index shared by all sessions. The OSM node is on the centreline.
// Preserve it separately from the pole, whose inferred offset is signed in
// the driver's frame. Heading uses the simulator's clockwise angle from -Z.
export const signalTileSize=128
export const tileKey=(x,z)=>x*65536+z
const grid=x=>Math.floor(x/signalTileSize)
// A level crossing sign can be mapped on the same node as a stop board. It then
// hangs below the board on the same mast.
const boardMasts=new Map(tramStopBoards.map(row=>[row[0],row]))
let tiles

export function signalTiles(){
  if(tiles)return tiles
  tiles=new Map()
  for(const [id,x,z,a,offset,base,kind,ref='',flags=0] of [...data.items,...tramStopBoards,...levelCrossings.signs]){
    if((flags&tramGroundBoard)&&!(flags&tramGroundBoardPole))continue
    const c=Math.cos(a/10000),b=Math.sin(a/10000)
    const mast=kind==='bü'&&boardMasts.get(id),face=wallBoards.get(id)
    const side=mast?mast[4]:face?face-wallBracket:offset,height=mast?mast[5]-55:base
    const u=(x+c*side)/100,v=(z+b*side)/100
    const key=tileKey(grid(u),grid(v))
    let sites=tiles.get(key)
    if(!sites)tiles.set(key,sites=[])
    sites.push({id,x:u,z:v,c,b,offset:side/100,base:height/100,kind,ref,flags:face?flags|tramWallBoard:flags,
      axisX:x/100,axisZ:z/100})
  }
  return tiles
}

const envelope={vr:2.08,lf6:2.06,zs3:2.06,zs3v:2.06,ne1:2.06,hp:2.04,ks:2.01,
  vks:2.01,sh:1.93,rep:1.92,manual:1.91,motor:1.91,drive:1.91}
// A dwarf stopping board fits between the two tracks of a pair.
const minGap=({kind,flags})=>kind==='sh7'&&flags&1?1.48:envelope[kind]||1.94

function segment(a,b,from,opposing=false){
  const x=a.x-(opposing?2*a.offset*a.c:0),z=a.z-(opposing?2*a.offset*a.b:0)
  const dx=b.x-(opposing?2*b.offset*b.c:0)-x,dz=b.z-(opposing?2*b.offset*b.b:0)-z
  const length=Math.hypot(dx,dz)
  return {x,z,dx,dz,from,opposing,length,inv:length>1e-5?1/(length*length):0}
}

function project(q,x,z){
  return Math.max(0,Math.min(1,((x-q.x)*q.dx+(z-q.z)*q.dz)*q.inv))
}

function gap2(q,x,z,t=project(q,x,z)){
  return (q.x+t*q.dx-x)**2+(q.z+t*q.dz-z)**2
}

// An OSM mast can be safe relative to the raw tracks but not to a smoothed
// branch or a second track added on the return journey. Index the route
// once, then refine only the handful of metres next to each loaded object.
export function signalAlignment(track){
  const bins=new Map(),stride=12
  const start=track.begin,end=track.finish
  const stops=track.route.stops.filter(s=>s.surface&&!s.technical&&s.index>=track.low&&s.index<=track.high)
  const boards=track.route.branches.map(q=>track.at(q.pos-9,1.835))
  for(let from=start;from<end;from+=stride){
    const f=track.frame(Math.min(from+stride/2,end))
    if((f.level??f.y)<4)continue
    for(let i=grid(f.x-21);i<=grid(f.x+21);i++)for(let j=grid(f.z-21);j<=grid(f.z+21);j++){
      const key=tileKey(i,j)
      let bin=bins.get(key)
      if(!bin)bins.set(key,bin=[])
      bin.push({from,x:f.x,z:f.z})
    }
  }
  function refine(range){
    if(range.parts)return range.parts
    const parts=range.parts=[]
    let a=track.frame(range.from)
    for(let s=range.from;s<Math.min(end,range.from+stride);s++){
      const b=track.frame(Math.min(end,s+1))
      parts.push(segment(a,b,s))
      if(a.offset>.055||b.offset>.055)parts.push(segment(a,b,s,true))
      a=b
    }
    return parts
  }
  return site=>{
    const {x,z,axisX,axisZ,kind}=site
    const bin=bins.get(tileKey(grid(x),grid(z)))
    let best=Infinity,at=0,facing=false,trackGap=Infinity
    if(bin)for(const range of bin){
      if((x-range.x)**2+(z-range.z)**2>21*21)continue
      for(const q of refine(range)){
        trackGap=Math.min(trackGap,gap2(q,x,z))
        if(trackGap<minGap(site)**2)return null
        if(kind==='sh7'&&q.opposing)continue
        const t=project(q,axisX,axisZ),d=gap2(q,axisX,axisZ,t)
        if(d>=best)continue
        best=d
        at=q.from+t
        facing=!q.opposing&&(q.dx*site.b-q.dz*site.c)>.91*q.length
      }
    }
    // Lights are game scenery only. A change of switch or a reversal
    // creates a new Track and re-evaluates the facing direction. Do not
    // command a display aspect absent on a recorded stop-only signal.
    const active=facing&&best<(kind==='sh7'?2.3:1.38)**2&&!(site.flags&64)
    const near=best<6.4**2
    if(near){
      const f=track.frame(at)
      if((f.level??f.y)<11.38)return null
      for(const stop of stops){
        const sources=stopBoardSources(track,stop)
        if(sources?.sites.some(source=>source.id===site.id)){
          return {active,trackGap:Math.sqrt(trackGap),at,
            stopBoard:!['ne5','sh7','bü'].includes(kind),
            singleBoard:!sources.byVehicle&&sources.single?.id===site.id&&sources.coupled?.id!==site.id}
        }
      }
      // The stop target already has one H board. Nearby long-train marks
      // only stay when they have a distinct, readable stopping distance.
      for(const stop of stops){
        const d=at-stopTarget(track,stop)
        if(Math.abs(d)>65)continue
        if(!hasRegionalPlatforms(stop)&&best<2.8**2&&d>-6&&d<38)return null
        if((kind==='ne5'||kind==='sh7')&&active&&Math.abs(d-2.21)<(site.ref?3:12))return null
        if(Math.abs(d-2.21)<1.07&&best<1.55**2)return null
      }
      // The dynamic route-arrow boards stay in place when a switch changes.
      for(const [u,,v] of boards)if((x-u)**2+(z-v)**2<1.22)return null
      const single=f.offset<.055,step=single?32:24
      const pole=Math.round(at/step)*step
      if(Math.abs(at-pole)<1.2&&!stops.some(s=>pole>=s.pos-67&&pole<=s.pos+41)){
        const frame=track.frame(pole)
        for(const lateral of single?[-2.405]:[1.715,-1.715-2*frame.offset]){
          const u=frame.x+frame.c*lateral,v=frame.z+frame.b*lateral
          if((u-x)**2+(v-z)**2<.54**2)return null
        }
      }
    }
    return {active,trackGap:Math.sqrt(trackGap),at:near?at:null}
  }
}

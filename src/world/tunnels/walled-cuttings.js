import { Batch,S } from '../../rendering/geometry.js'
import { elevationNear } from '../../track/gradients.js'
import { reliefDrop } from '../terrain/relief.js'
import { tunnels } from './line-tunnels-path.js'
import { tunnelGrade } from './line-tunnels-grade.js'

// Two tram underpasses between vertical walls, which are too steep for the
// two-metre terrain grid. The heights come from build-nordstadt-cutting.py
// and build-neureut-underpass.py in scripts/.
const step=2
// Metres of wall beyond the northern and southern portal, and its sides:
// 1 is west of the track, -1 east. A wing closes a wall that ends in a bank.
// Lift is the height of the grass behind the eastern and western wall.
const sites=[
  // Knielinger Allee to Haus Bethlehem. North of the road the eastern side
  // is a grass bank, while a wall supports the path on the western side.
  {underpass:'Franz-Lust-Straße',north:[150,[1]],south:[172,[-1,1]],
    bridges:[-1700,-1480,-3720,-1900],lift:[-.035,-.035]},
  // Neureut-Kirchfeld to Eggenstein Süd. The trough follows the bend.
  // Mean of OSM 158927038 and 158927039, walls OSM 1385159901/2.
  {underpass:'Linkenheimer Landstraße',north:[214,[-1,1]],south:[206,[-1,1]],
    // The service road on the western side lies up to 5 cm below the land.
    bridges:[-455,-405,-6130,-6065],lift:[.004,-.08],
    centre:[[-370.4,-6352],[-375.9,-6328],[-381.9,-6304],[-387.9,-6280],[-393.6,-6256],
      [-399.2,-6232],[-404.9,-6208],[-410.3,-6184],[-415.6,-6160],[-420.7,-6136],[-425.6,-6112],
      [-430.5,-6088],[-435.2,-6064],[-439.8,-6040],[-444.3,-6016],[-448.7,-5992],[-452.9,-5968],
      [-457.2,-5944],[-461.3,-5920],[-465.2,-5896],[-469.1,-5872]]}
].map(prepare)

function prepare(site){
  const tube=tunnels.find(t=>t.underpass===site.underpass)
  const offset=tube.half+.14
  // The grid needs one cell diagonal to climb from the floor to the land.
  const floor=offset+2*Math.SQRT2
  const at=site.centre?bend(tube,site.centre):tube.frame
  const frames=[]
  for(let s=-site.north[0];s<=tube.length+site.south[0];s+=step)frames.push(at(s))
  const x=frames.map(f=>f.x),z=frames.map(f=>f.z)
  const tiles=[Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z)]
    .map((v,i)=>Math.floor((v+(i%2?floor:-floor))/192))
  return {...site,tube,offset,floor,shelf:floor+2*Math.SQRT2+.2,at,frames,tiles}
}

// Continue the frames of the short tunnel along the curve of both ramps.
function bend(tube,points){
  const from=s=>{
    const f=tube.frame(s<0?0:tube.length),dir=s<0?-1:1
    let x=f.x,z=f.z,left=Math.abs(s<0?s:s-tube.length)
    const rest=points.filter(p=>(p[1]-z)*dir>1)
    if(dir<0)rest.reverse()
    for(const [i,[u,v]]of rest.entries()){
      const l=Math.hypot(u-x,v-z)
      if(left<=l||i===rest.length-1)return [x+(u-x)*left/l,z+(v-z)*left/l]
      left-=l;x=u;z=v
    }
  }
  return s=>{
    if(s>=0&&s<=tube.length)return tube.frame(s)
    const [x,z]=from(s),out=s<0?-9:9
    // Outside the portal look along the chord of the next few metres.
    const a=s<0?from(s+out):from(Math.max(s-9,tube.length+.01))
    const b=s<0?from(Math.min(s+9,-.01)):from(s+out)
    const l=Math.hypot(b[0]-a[0],b[1]-a[1])
    return {x,z,b:(b[0]-a[0])/l,c:-(b[1]-a[1])/l,s}
  }
}

// The bridges leave about 5.3 m above the rails, enough for the contact
// wire at 4.76 m. Its messenger is fixed to the underside of the decks.
export const lowBridgeAt=(x,z)=>sites.some(({bridges:[a,b,c,d]})=>x>a&&x<b&&z>c&&z<d)

const railAt=f=>elevationNear(f.x,f.z,f.b,-f.c,9,NaN)
function walled({tube,north,south},s,side){
  if(s>=0&&s<=tube.length)return false
  const [reach,sides]=s<0?north:south
  return (s<0?-s:s-tube.length)<=reach&&sides.includes(side<0?-1:1)
}

// Mapped as separate bridges, the roads share one deck over the trough.
export function sharedDeck({ix,iz},points){
  const {tube}=sites[1],a=tube.frames[0]
  return points.every(p=>{
    const u=ix*192+p.x-a.x,v=iz*192+p.y-a.z
    const s=u*a.b-v*a.c,side=u*a.c+v*a.b
    return s>-2&&s<tube.length+7&&Math.abs(side)<tube.half+3
  })
}

// Cut the ground between the walls for drawing only. Paths, trees and
// traffic beside the cutting keep the independent land survey.
const siteIn=(ix,iz)=>sites.find(({tiles:[a,b,c,d]})=>ix>=a&&ix<=b&&iz>=c&&iz<=d)
export const hasCutting=(ix,iz)=>!!siteIn(ix,iz)
export function carveCutting(grid,ix,iz){
  const site=siteIn(ix,iz)
  if(!site)return grid
  const result=grid.slice(),{frames,floor}=site
  const z0=frames[0].z,scale=(frames.length-1)/(frames.at(-1).z-z0)
  for(let j=0;j<97;j++)for(let i=0;i<97;i++){
    const x=ix*192+2*i,z=iz*192+2*j
    // The line always runs south. Start at the frame with this northing.
    let n=Math.round(Math.max(0,Math.min(frames.length-1,(z-z0)*scale)))
    if(Math.abs(x-frames[n].x)>40)continue
    let f,along
    for(let k=0;k<20;k++){
      f=frames[n];along=(x-f.x)*f.b-(z-f.z)*f.c
      const next=n+Math.round(along/step)
      if(next===n||next<0||next>=frames.length)break
      n=next
    }
    const s=f.s+along,side=(x-f.x)*f.c+(z-f.z)*f.b
    if(Math.abs(side)>floor||!walled(site,s,side))continue
    const rail=railAt(site.at(s))
    if(!Number.isFinite(rail))continue
    const k=j*97+i
    result[k]=Math.max(result[k],Math.ceil(-(rail-.03)/.05))
  }
  return result
}

// The mapped railway land continues over the common deck. Turn its ballast
// into grass between the roads. The texture has two pixels per metre.
export function coverDeck(pixels,edge,ix,iz){
  const site=siteIn(ix,iz)
  if(!site?.centre)return
  const {tube}=site,a=tube.frames[0]
  for(let j=0;j<edge;j++)for(let i=0;i<edge;i++){
    const u=(ix+(i+.5)/edge)*192-a.x,v=(iz+(j+.5)/edge)*192-a.z
    const s=u*a.b-v*a.c,side=u*a.c+v*a.b
    if(s<0||s>tube.length||Math.abs(side)>16)continue
    const k=4*(j*edge+i)
    if(pixels[k+3]===S.ballast)pixels.set([0x96,0xa9,0x5a,S.lawn],k)
  }
}

export const hasWalls=tube=>sites.some(q=>q.tube===tube)

export function cuttingWalls(root,tube,mat){
  const site=sites.find(q=>q.tube===tube),{offset,shelf,north,south,lift}=site
  const b=new Batch(),start=tube.frames[0],base=tunnelGrade(tube)(0)
  // Coordinates relative to the tunnel model, heights in metres above rail
  // datum. The road datum is 0.2 m lower.
  const at=(f,x,h)=>[f.x-start.x+x*f.c,h-base,f.z-start.z+x*f.b]
  const land=(f,x)=>-.2-reliefDrop(f.x+x*f.c,f.z+x*f.b)
  const quad=(flip,a,c,d,e,colour,surface)=>flip?b.quad(e,d,c,a,colour,surface):b.quad(a,c,d,e,colour,surface)
  function wall(from,reach,dir,side){
    let prev
    for(let i=0;i<=Math.ceil(reach/step);i++){
      const f=site.at(from+dir*Math.min(reach,i*step)),rail=railAt(f)
      if(!Number.isFinite(rail))throw Error('Missing rail profile beside '+tube.underpass)
      const x=side*offset,ground=land(f,x+side*.4)
      const row={f,rail,x,foot:Math.min(rail,ground)-.5,top:ground+.16,
        near:ground-.035,strip:[]}
      for(let k=0;k<=6;k++){
        const u=x+side*(.34+(shelf-offset-.34)*k/6)
        row.strip.push(at(f,u,land(f,u)+(k?lift[+(side>0)]:-.035)))
      }
      if(prev){
        const flip=dir*side>0,p=prev,q=row
        quad(flip,at(p.f,x,p.foot),at(q.f,x,q.foot),at(q.f,x,q.top),at(p.f,x,p.top),i%4?0x8e9390:0x898e8b,S.concrete)
        const back=x+side*.34
        quad(flip,at(p.f,x,p.top),at(q.f,x,q.top),at(q.f,back,q.top),at(p.f,back,p.top),0xb0b2aa,S.concrete)
        quad(flip,at(p.f,back,p.top),at(q.f,back,q.top),at(q.f,back,q.near-.1),at(p.f,back,p.near-.1),0x8e9390,S.concrete)
        // Restore the land above the part of the grid behind the wall.
        for(let k=1;k<q.strip.length;k++)
          quad(flip,p.strip[k-1],q.strip[k-1],q.strip[k],p.strip[k],0x8d9a5c,S.lawn)
        if(p.top-p.rail>1){
          const r=x+side*.17
          for(const h of [.52,1.04])b.bar(at(p.f,r,p.top+h),at(q.f,r,q.top+h),.024,0x58645f,S.steel,4)
          b.bar(at(p.f,r,p.top),at(p.f,r,p.top+1.04),.026,0x58645f,S.steel,4)
        }
      }
      prev=row
    }
    return prev
  }
  // A return wall where a side ends in the open bank.
  function wing(s,from,to,side){
    const f=site.at(s),foot=railAt(f)-.5
    for(const flip of [false,true])
      quad(flip,at(f,side*from,foot),at(f,side*to,foot),at(f,side*to,land(tube.frame(Math.max(s,0)),side*to)+.1),
        at(f,side*from,land(tube.frame(Math.max(s,0)),side*from)+.1),0x8e9390,S.concrete)
  }
  for(const side of south[1])wall(tube.length,south[0],1,side)
  for(const side of north[1])wall(0,north[0],-1,side)
  if(north[1].length===1){
    wing(-north[0],offset,shelf,1)
    wing(-.05,tube.half+1.1,13.5,-1)
  }
  // The ground is cut away up to the first grid row behind each portal.
  const w=tube.half+1.27
  for(const [a,c] of [[0,3],[tube.length-3,tube.length]]){
    const f=tube.frame(a),q=tube.frame(c)
    const top=(p,x,d)=>at(p,x,land(p,x)-d)
    b.quad(top(f,-w,.035),top(q,-w,.035),top(q,w,.035),top(f,w,.035),0x9b9d96,S.concrete)
    b.quad(top(f,w,.036),top(q,w,.036),top(q,-w,.036),top(f,-w,.036),0x9b9d96,S.concrete)
  }
  b.mesh(mat.main,root).name='Cutting walls'
}

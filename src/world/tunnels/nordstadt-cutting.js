import { Batch,S } from '../../rendering/geometry.js'
import { elevationNear } from '../../track/gradients.js'
import { reliefDrop } from '../terrain/relief.js'
import { tunnels } from './line-tunnels-path.js'
import { tunnelGrade } from './line-tunnels-grade.js'

// The S1 and S11 run below street level from Knielinger Allee to Haus
// Bethlehem. The heights come from scripts/build-nordstadt-cutting.py.
// Only the vertical walls beside Franz-Lust-Straße are too steep for the
// two-metre terrain grid. Everywhere else the banks are part of the DGM.
const tube=tunnels.find(t=>t.underpass==='Franz-Lust-Straße')
const offset=tube.half+.14,step=2
// Metres of wall beyond the portals. North of the road the eastern side
// is a grass bank, while a wall supports the path on the western side.
const north=150,south=172
// The grid needs one cell diagonal to climb from the floor to the land.
const floor=offset+2*Math.SQRT2
const shelf=floor+2*Math.SQRT2+.2

// The bridges leave about 5.3 m above the rails, enough for the contact
// wire at 4.76 m. Its messenger is fixed to the underside of the decks.
export const lowBridgeAt=(x,z)=>x>-1700&&x< -1480&&z>-3720&&z< -1900

const railAt=f=>elevationNear(f.x,f.z,f.b,-f.c,9,NaN)
const walled=(s,side)=>s>tube.length&&s<=tube.length+south||side>0&&s<0&&s>=-north

// Cut the ground between the walls for drawing only. Paths, trees and
// traffic beside the cutting keep the independent land survey.
export function carveCutting(grid,ix,iz){
  const result=grid.slice()
  const first=tube.frames[0],last=tube.frames.at(-1)
  for(let j=0;j<97;j++)for(let i=0;i<97;i++){
    const x=ix*192+2*i,z=iz*192+2*j
    const end=z>(first.z+last.z)*.5?last:first
    const u=x-end.x,v=z-end.z
    const s=end.s+u*end.b-v*end.c,side=u*end.c+v*end.b
    if(Math.abs(side)>floor||!walled(s,side))continue
    const rail=railAt(tube.frame(s))
    if(!Number.isFinite(rail))continue
    const k=j*97+i
    result[k]=Math.max(result[k],Math.ceil(-(rail-.03)/.05))
  }
  return result
}

export function cuttingWalls(root,tube,mat){
  const b=new Batch(),start=tube.frames[0],base=tunnelGrade(tube)(0)
  // Coordinates relative to the tunnel model, heights in metres above rail
  // datum. The road datum is 0.2 m lower.
  const at=(f,x,h)=>[f.x-start.x+x*f.c,h-base,f.z-start.z+x*f.b]
  const land=(f,x)=>-.2-reliefDrop(f.x+x*f.c,f.z+x*f.b)
  const quad=(flip,a,c,d,e,colour,surface)=>flip?b.quad(e,d,c,a,colour,surface):b.quad(a,c,d,e,colour,surface)
  function wall(from,reach,dir,side){
    let prev
    for(let i=0;i<=Math.ceil(reach/step);i++){
      const f=tube.frame(from+dir*Math.min(reach,i*step)),rail=railAt(f)
      if(!Number.isFinite(rail))throw Error('Missing rail profile beside Franz-Lust-Straße')
      const x=side*offset,ground=land(f,x+side*.4)
      const row={f,rail,x,foot:Math.min(rail,ground)-.5,top:ground+.16,
        edge:land(f,side*shelf)-.035,near:ground-.035}
      if(prev){
        const flip=dir*side>0,p=prev,q=row
        quad(flip,at(p.f,x,p.foot),at(q.f,x,q.foot),at(q.f,x,q.top),at(p.f,x,p.top),i%4?0x8e9390:0x898e8b,S.concrete)
        const back=x+side*.34
        quad(flip,at(p.f,x,p.top),at(q.f,x,q.top),at(q.f,back,q.top),at(p.f,back,p.top),0xb0b2aa,S.concrete)
        quad(flip,at(p.f,back,p.top),at(q.f,back,q.top),at(q.f,back,q.near-.1),at(p.f,back,p.near-.1),0x8e9390,S.concrete)
        // Restore the land above the part of the grid behind the wall.
        quad(flip,at(p.f,back,p.near),at(q.f,back,q.near),at(q.f,side*shelf,q.edge),at(p.f,side*shelf,p.edge),0x8d9a5c,S.lawn)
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
    const f=tube.frame(s),foot=railAt(f)-.5
    for(const flip of [false,true])
      quad(flip,at(f,side*from,foot),at(f,side*to,foot),at(f,side*to,land(tube.frame(Math.max(s,0)),side*to)+.1),
        at(f,side*from,land(tube.frame(Math.max(s,0)),side*from)+.1),0x8e9390,S.concrete)
  }
  for(const side of [-1,1])wall(tube.length,south,1,side)
  wall(0,north,-1,1)
  wing(-north,offset,shelf,1)
  wing(-.05,tube.half+1.1,13.5,-1)
  // The ground is cut away up to the first grid row behind each portal.
  const w=tube.half+1.27
  for(const [a,c] of [[0,3],[tube.length-3,tube.length]]){
    const f=tube.frame(a),q=tube.frame(c)
    b.quad(at(f,-w,-.235),at(q,-w,-.235),at(q,w,-.235),at(f,w,-.235),0x9b9d96,S.concrete)
    b.quad(at(f,w,-.236),at(q,w,-.236),at(q,-w,-.236),at(f,-w,-.236),0x9b9d96,S.concrete)
  }
  b.mesh(mat.main,root).name='Nordstadt cutting walls'
}

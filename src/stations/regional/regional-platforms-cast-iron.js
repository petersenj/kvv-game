import { S } from '../../rendering/geometry.js'

// The historic platform hall at Ettlingen Stadt: fluted cast-iron columns,
// lattice trusses, a skylight on each slope and boarded gables. Dimensions
// other than the roof outline are estimated from photographs.
const sides=[-1,1]
export const castIron={
  soffit:0x4a5349,rib:0x45614a,eaves:0x38493c,verge:0x8d4b3f,skylight:[2.4,3.7]
}
const green=0x5c8d59,cream=0xc9c794,pipe=0x8b9695

// Radius and height of each moulding. The shaft follows, then the capital.
const base=[[.19,.1],[.19,.24],[.155,.29],[.155,.86],[.195,.92],[.195,.99],[.15,1.05],
  [.15,1.34],[.185,1.39],[.185,1.46],[.13,1.52]]
const capital=[[.112,-.62],[.15,-.58],[.15,-.52],[.118,-.47],[.125,-.34],[.2,-.13],[.2,-.07]]

export function castColumn(b,frame,x,s,y,h){
  const ring=(r,level,flute=1)=>Array.from({length:20},(_,i)=>{
    const t=i*Math.PI/10,d=i%2?r*flute:r
    return frame.at(x-Math.sin(t)*d,level,s-Math.cos(t)*d)
  })
  frame.box(b,x,y+.05,s,.38,.1,.38,green,S.steel)
  b.loft(base.map(([r,l])=>ring(r,y+l)),green,S.steel)
  b.loft([ring(.128,y+1.5,.86),ring(.112,y+h-.6,.86)],green,S.steel)
  b.loft(capital.map(([r,l])=>ring(r,y+h+l)),green,S.steel)
  frame.box(b,x,y+h-.035,s,.44,.07,.44,green,S.steel)
}

export function downpipe(b,frame,x,s,y,eaves,top){
  const a=x+Math.sign(x)*.22,h=y+3.9
  b.bar(frame.at(eaves,top,s),frame.at(eaves,top-.3,s),.05,pipe,S.steel,6)
  b.bar(frame.at(eaves,top-.3,s),frame.at(a,h,s),.05,pipe,S.steel,6)
  b.bar(frame.at(a,h,s),frame.at(a,y,s),.05,pipe,S.steel,6)
}

// Ties stay just above the eaves, clear of the overhead wires below.
export function hallTrusses(b,{frame,from,to,half,level},stations,inset,thickness){
  const {at}=frame,rib=castIron.rib
  const under=(x,s)=>level(x,s)-thickness-.05
  const tie=level(half,from)+.3
  const lean=(level(0,from)-level(half,from))/half
  const reach=(under(0,from)-tie)/lean
  const bar=(p,q,r)=>b.bar(p,q,r,rib,S.steel,4)
  for(const s of stations){
    for(const d of sides){
      bar(at(0,under(0,s),s),at(d*(half-inset),under(half-inset,s),s),.07)
      const n=6
      for(let i=0;i<n;i++){
        const x=d*reach*i/n,u=d*reach*(i+1)/n
        bar(at(x,tie,s),at(x,under(x,s),s),.032)
        if(i<n-1)bar(at(x,under(x,s),s),at(u,tie,s),.032)
      }
    }
    bar(at(-reach,tie,s),at(reach,tie,s),.06)
  }
  // Lattice girders run beside the skylights, along the whole hall.
  for(const d of sides){
    const x=d*(castIron.skylight[1]+.25),top=under(x,from),low=top-.95
    const n=Math.round((to-from-.6)/1.6),step=(to-from-.6)/n,start=from+.3
    for(const y of [top,low])bar(at(x,y,start),at(x,y,to-.3),.045)
    for(let i=0;i<n;i++){
      const a=start+i*step
      bar(at(x,i%2?top:low,a),at(x,i%2?low:top,a+step),.028)
      bar(at(x,low,a),at(x,top,a),.022)
    }
  }
  // Boarded triangles close both ends, set back behind the verge.
  for(const [s,out] of [[from+.35,-1],[to-.35,1]]){
    const n=Math.ceil(reach/.28)
    for(const d of sides)for(let i=0;i<n;i++){
      const x=d*reach*i/n,u=d*reach*(i+1)/n
      const face=(z,c)=>b.quad(at(x,tie,z),at(x,under(x,s),z),at(u,under(u,s),z),at(u,tie,z),c,S.matte)
      face(s+out*.02,i%2?cream:0xc2c08c)
      face(s-out*.02,castIron.soffit)
    }
    frame.box(b,0,tie,s,2*reach,.13,.12,rib,S.steel)
  }
}

import { Batch, S, glow } from '../rendering/geometry.js'
import { hazard } from '../simulation/turn-signals.js'
import { comboDepth, comboCentre } from './models/lamp-bulb.js'

// Lamps that change during the trip sit just in front of the fixed housings of
// each model. They are built when first lit, so parked trains never need them.
//
// A model lists its lenses for the right half of a nose as [x, y, radius], or
// as [x0, x1, y0, y1] for a rectangular one. `point` puts them on the bodywork.
// `combo` is a single lamp with the indicator inside the brake light's ring.
// `side` lists the indicators along each wall: `end` is measured from either end
// of the train, `middle` within a middle section, `short` within a GT8 link.
const brakeRed=[0xff2413,0xffa58c],amber=[0xff9410,0xffdc8c]

function lens(b,point,spec,out,[color,core]){
  if(spec.length===4){
    const [x0,x1,y0,y1]=spec,inset=.018
    const plate=(d,k)=>[point(x0+d,y0+d,k),point(x1-d,y0+d,k),point(x1-d,y1-d,k),point(x0+d,y1-d,k)]
    b.quad(...plate(0,out),color,S.light)
    b.quad(...plate(inset,out+.003),core,S.light)
    return point((x0+x1)/2,(y0+y1)/2,out+.1)
  }
  const [x,y,r]=spec
  b.bar(point(x,y,out),point(x,y,out+.004),r,color,S.light,16)
  b.bar(point(x,y,out+.004),point(x,y,out+.007),r*.62,core,S.light,16)
  return point(x,y,out+.1)
}

function comboCentreLens(b,point,[x,y,r],[color,core]){
  const z=comboDepth.centre
  b.bar(point(x,y,z),point(x,y,z+.004),r*comboCentre,color,S.light,20)
  b.bar(point(x,y,z+.004),point(x,y,z+.006),r*.42,core,S.light,16)
  return point(x,y,z+.1)
}
function comboRing(b,point,[x,y,r],[color,core]){
  const z=comboDepth.ring
  b.bar(point(x,y,z),point(x,y,z+.005),r*.97,color,S.light,20)
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7,u=x+Math.cos(a)*r*.8,v=y+Math.sin(a)*r*.8
    b.bar(point(u,v,z+.005),point(u,v,z+.007),r*.08,core,S.light,6)
  }
  return point(x,y,z+.1)
}

// The unlit lens and its black mount belong to the car body.
export function sideHousing(b,d,z,{x,y}){
  for(const v of y){
    b.box(d*(x-.027),v,z,.04,.22,.09,0x20272c,S.rubber)
    b.box(d*(x-.012),v,z,.03,.18,.064,0xc9ced0,S.steel)
  }
}
export function sidePositions(side,car,len,plain){
  if(!side)return []
  if(car===1)return (plain&&len<3.5?side.short:side.middle)??[]
  return side.end.map(q=>car===0?q:{...q,z:len-q.z})
}

export function signalLamps(mat){
  const pending={brake:[],left:[],right:[]},built={brake:[],left:[],right:[]}
  const shown={brake:false,left:false,right:false}
  function add(kind,parent,colors,size,build){
    pending[kind].push(()=>{
      const b=new Batch(),halos=build(b,colors)
      const mesh=b.mesh(mat.main,parent)
      mesh.name=kind==='brake'?'Bremslicht':'Blinker'
      for(const at of halos)glow(mesh,mat.flare,at,size,size,colors[0],.85)
      built[kind].push(mesh)
    })
  }
  // `parent` holds one end of the train, with its nose towards negative z.
  // The rear end is turned round, which swaps its left and right.
  function nose(parent,spec,tail){
    for(const d of [-1,1]){
      const point=(x,y,out)=>spec.point(x*d,y,out)
      const place=lenses=>(b,colors)=>lenses.map(q=>lens(b,point,q,spec.out,colors))
      const turnSide=(tail?-d:d)<0?'left':'right'
      if(spec.combo){
        add(turnSide,parent,amber,1.15,(b,colors)=>[comboCentreLens(b,point,spec.combo,colors)])
        if(tail)add('brake',parent,brakeRed,1.3,(b,colors)=>[comboRing(b,point,spec.combo,colors)])
        continue
      }
      if(spec.turn)add(turnSide,parent,amber,1.15,place(spec.turn))
      if(tail)add('brake',parent,brakeRed,1.3,place(spec.brake))
    }
    if(tail&&spec.centre)add('brake',parent,brakeRed,.5,(b,[color])=>{
      const [x,y,z,w,h]=spec.centre
      b.box(x,y,z,w,h,.01,color,S.light)
      return []
    })
  }
  function repeater(parent,{x,y,z,size:[w,h,l]}){
    for(const d of [-1,1])add(d<0?'left':'right',parent,amber,.5,(b,[color])=>{
      for(const v of y)b.sphere(d*x,v,z,w,h,l,color,S.light,10)
      return [[d*(x+.05),y.reduce((n,v)=>n+v,0)/y.length,z]]
    })
  }
  function show(kind,on){
    if(on===shown[kind])return
    shown[kind]=on
    for(const build of pending[kind].splice(0))build()
    for(const mesh of built[kind])mesh.visible=on
  }
  return {nose,repeater,signal(braking,side=0){
    show('brake',!!braking);show('left',side<0||side===hazard);show('right',side>0)
  }}
}

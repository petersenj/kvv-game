// Street furniture and vegetation share the same two opaque batches as roads.
// Positions, bearings, clearances and densities come from build-roads.py.
import { entenfangFoliage } from '../terrain/entenfang-woods.js'
import nordstadt from '../../data/nordstadt-trees.json' with {type:'json'}
import { alleeTrees,alleeTreeNear } from './waldstadt-trees.js'
import { globeLamp,globeLampAt } from './karl-wilhelm-platz.js'
import innerCity from '../../data/inner-city-trees.json' with {type:'json'}
import albtal from '../../data/albtal-trees.json' with {type:'json'}
import ettlingen from '../../data/albtal-hedges.json' with {type:'json'}
import { onRueppurrer,addRueppurrer } from './rueppurrer-strasse.js'
import { onBoulevard } from './boulevard.js'
import { S, tint, random, Batch } from '../../rendering/geometry.js'
import { Details } from '../scenery-atlas.js'
import { tileMask } from '../terrain/terrain-woods.js'
import { groundElevation } from '../terrain/terrain-dem.js'
import { spray,shrub,roundCrown,bough } from '../foliage.js'
import { lower } from '../terrain/relief.js'
import { signalDrop } from '../traffic/traffic-roads.js'
import { bridgePath,riverBridges } from '../bridges/river-bridges-data.js'
import { roadTunnelPortalAt } from './road-tunnels-profile.js'
import { kuehlerKrugWoods } from '../terrain/kuehler-krug-woods.js'

const TREE=64,PINE=65,CAR=69,LAMP=70,BENCH=71,BIN=72,ZEBRA=73,CROSSING=74,SIGNAL=75
const HEDGE=40,FENCE=41
const foliage=22,tau=2*Math.PI
const greens=[0x98b568,0x8aaa57,0xa1b964,0x87a65a,0x9ea951,0x77935d,0xafbd72]
const paint=[0x9f2522,0xc7c8c3,0xe2e1d8,0x3c474c,0x233145,0x73787b,0x32527a,
  0x232527,0xafaca3,0x5b6863,0x8a928e,0xd4d8da,0xe3e3df,0x353639]
const pick=(r,items)=>items[Math.floor(r()*items.length)]

// Local +u points along the street, +v to the right in east/south coordinates.
function frame(x,z,angle,drop=0) {
  const c=Math.cos(angle),s=Math.sin(angle)
  return (u,y,v)=>[x+c*u-s*v,y-drop,z+s*u+c*v]
}

function beam(b,q,u,y,v,length,height,width,color,m=S.matte) {
  const l=u-length/2,r=u+length/2,a=v-width/2,k=v+width/2
  const bottom=y-height/2,top=y+height/2
  const low=[q(l,bottom,a),q(r,bottom,a),q(r,bottom,k),q(l,bottom,k)]
  const high=[q(l,top,a),q(r,top,a),q(r,top,k),q(l,top,k)]
  b.loft([low,high],color,m)
  b.fan(high,color,m)
  b.fan(low,color,m)
}

function leaf(d,tile,x,z,y,w,h,a,lean,tone,flip=false) {
  const u=Math.cos(a),v=Math.sin(a),l=u*w*.5,k=v*w*.5
  const tx=x+v*lean,tz=z-u*lean
  d.stamp(tile,[x-l,y,z-k],[x+l,y,z+k],[tx+l,y+h,tz+k],[tx-l,y+h,tz-k],tone,foliage,flip)
}

// Break up broad grassy banks with small clumps along the contour. Use
// the surveyed triangles for both ends so the blades meet sloping ground.
export function verge(ctx,cells){
  const {ix,iz,ground,clear,d,r}=ctx
  let mask
  for(let i=0;i<510;i++){
    const x=3+r()*186,z=3+r()*186
    const j=Math.round(z/2)*97+Math.round(x/2)
    if(clear?.[j])continue
    const dx=ground[j+1]-ground[j-1],dz=ground[j+97]-ground[j-97]
    const rise=Math.hypot(dx,dz)
    if(rise<9||rise>79)continue
    const code=cells[4*(Math.floor(z*2)*384+Math.floor(x*2))+3]
    if(code!==0&&code!==7&&code!==18)continue
    mask??=tileMask(ix,iz)
    if(!mask||mask[2*(Math.floor(z/8)*24+Math.floor(x/8))]<26)continue
    if(roadTunnelPortalAt(ix*192+x,iz*192+z,2))continue
    const angle=Math.atan2(-dx,dz),tone=pick(r,greens)
    for(let k=0;k<3;k++){
      const length=.56+r()*.61,a=angle+(r()-.5)*.81
      const u=Math.cos(a),v=Math.sin(a)
      const height=.24+r()*.39
      const base=s=>{
        const px=x+s*u+(k-1)*.43*v,pz=z+s*v-(k-1)*.43*u
        return [px,-ctx.drop(px,pz)-.055,pz]
      }
      const left=base(-length),right=base(length)
      const top=([px,y,pz])=>[px+.12*v,y+height,pz-.12*u]
      d.stamp(i%11===0?'wild':'grass',left,right,top(right),top(left),tone,foliage,k===1)
    }
  }
}

function tree(ctx,x,z,h,w,pine,near,wood=false) {
  const {b,d,r}=ctx,phase=r()*tau
  const trunkStart=b.p.length,crowns=d.crowns?.length||0
  const bark=pick(r,[0x655b49,0x786855,0x75655c,0x625e50])
  const color=pine?0x77966d:pick(r,greens)
  const trunk=Math.min(h*.017,w*.061,.284)
  const y=pine?h*.55:h*.423,start=d.p.length
  // The tile generator also seeds the cars and the species of the next
  // trees. Use the existing draws in place, deriving angles from phase.
  if(near){
    if(wood||pine)b.bar([x,0,z],[x,h*.584,z],trunk,bark,0,5,trunk*.325)
    else{
      const trunkRing=(height,radius,bend)=>Array.from({length:6},(_,j)=>{
        const a=phase+j*Math.PI/3
        const spread=radius*(j%2===0?.965:1.074)
        return [x+Math.cos(a)*spread+bend,height,z+Math.sin(a)*spread-bend*.42]
      })
      const drift=Math.sin(phase*13)*trunk
      b.loft([trunkRing(0,trunk*1.582,0),trunkRing(.427,trunk,0),
        trunkRing(h*.286,trunk*.836,drift*.75),trunkRing(y,trunk*.495,0),
        trunkRing(h*.575,trunk*.259,-drift)],bark,0)
    }
  }else if(!pine){
    // Crossing trunk faces stay readable at a distance for a fraction of
    // the vertices needed for a fully modelled cylindrical trunk.
    for(const dir of [0,1]){
      const dx=dir*trunk,dz=(1-dir)*trunk
      b.quad([x-dx,0,z-dz],[x+dx,0,z+dz],[x+dx*.6,y,z+dz*.6],[x-dx*.6,y,z-dz*.6],bark)
    }
  }
  if(pine){
    if(near)spray(d,'fir',x,z,h*.5,w*.881,h,phase+.921,0,color)
    for(let i=0;i<(near?3:2);i++){
      const span=w*(.91+r()*.092),shade=tint(color,.855+r()*.264)
      const t=phase+i*(near?2.0944:1.524)
      const dx=near?Math.sin(t)*w*.121:0,dz=near?-Math.cos(t)*w*.121:0
      // Three broad branches taper towards one central leader.
      spray(d,'fir',x+dx,z+dz,h*.5,span,near?h*.818:h,t,near?-w*.412:0,shade,i===1)
    }
    roundCrown(d,start,x,z,h*.241,w,h)
  }else if(!near){
    const tile=r()<.5?'oak':'leaves'
    for(let i=0;i<3;i++){
      const tilt=(r()-.5)*.136,shade=tint(color,.83+r()*.282)
      if(i===2)spray(d,tile,x,z,h*.716,w*.879,h*.417,phase+.814,w*(.714+tilt),shade,true)
      else spray(d,tile,x,z,h*(.612-.025*i),w,h*(.768-i*.066),phase+i*1.552,
        (i?-.259:.273)*w+tilt*w,shade,i===1)
    }
    roundCrown(d,start,x,z,h*.574,w,h*.753)
  }else{
    // A branch and its sloped leaf sprays have different silhouettes from
    // the street, cab and side windows. Keep their footprint inside the crown.
    const n=wood?4:5
    for(let i=0;i<n;i++){
      const a=phase+i*2.4,t=i/(n-1)
      const reach=w*(.214-.173*t*t)
      const dx=Math.cos(a)*reach,dz=Math.sin(a)*reach
      const u=x+dx,v=z+dz
      const top=h*(.497+.223*t+r()*.043)
      const shade=tint(color,.746+.223*t+r()*.159)
      const lean=r()-.5,twist=r()-.5
      const p=[x,y*(.619+t*.341),z]
      if(!wood){
        const joint=[x+dx*.535-dz*lean*.424,top-h*.09,z+dz*.535+dx*lean*.424]
        bough(b,p,joint,[u+dx*.326,top+h*.029,v+dz*.326],trunk*.587,bark)
        if(i<3)b.bar(joint,[u-dz*.677,top-h*.019,v+dx*.677],trunk*.264,bark,0,3,trunk*.057)
      }else if(i<2)b.bar(p,[u,top,v],trunk*.49,bark,0,3,trunk*.164)
      const span=w*(.611+t*.108)
      spray(d,'leaves',u,v,top,span,h*(.422+twist*.044),a+1.527,span*(.229+lean*.194),shade,i%2===0)
      spray(d,'oak',u,v,top+h*.021,span,h*(.36+.045*lean),a+twist*.821,span*.497,shade,i%2===1)
    }
    spray(d,'oak',x,z,h*.754,w*.711,h*.328,phase+1.938,w*.676,color)
    if(!wood)spray(d,'leaves',x,z,h*.469,w*.715,h*.289,phase-.614,w*.567,tint(color,.876))
    roundCrown(d,start,x,z,h*.591,w,h*.675)
    if(!wood && r()<.38)
      leaf(d,r()<.25?'wild':'grass',x,z,0,Math.min(w*.62,2.1),.31+r()*.23,phase,.03,0xb7bd8a)
  }
  if(wood && near){
    // Break up the open ground under the canopy. Keep these tufts close to
    // their trunk so the woodland edge still follows mapped roads and paths.
    for(let i=0;i<3;i++){
      const a=phase+2.4*i,radius=.25+.45*i
      const u=x+Math.cos(a)*radius,v=z+Math.sin(a)*radius
      const height=.48+.19*Math.sin(5*a)+.11*i
      leaf(d,i===2 && phase<1.6?'wild':'grass',u,v,-.035,1.76+.18*i,height,a+1.27,.09,
        i===0?0x809963:0xaab674,i===1)
    }
  }
  if(ctx.drop){
    const depth=ctx.drop(x,z)
    lower(b,trunkStart,depth)
    lower(d,start,depth)
    if(d.crowns)for(let k=crowns;k<d.crowns.length;k+=7)d.crowns[k+3]-=depth
  }
}

// A tree in the middle of a grove: two crossed crowns on a flat trunk. From
// the street the crowns close to one canopy, for a fraction of the detail.
function groveTree(ctx,x,z,height,width){
  const {b,d,r}=ctx,y=ctx.drop?-ctx.drop(x,z):0,angle=r()*tau,start=d.p.length
  const tone=pick(r,greens),trunk=Math.min(.3,height*.017),tile=r()<.5?'oak':'leaves'
  for(const [u,v] of [[trunk,0],[0,trunk]])
    b.quad([x-u,y,z-v],[x+u,y,z+v],[x+u*.6,y+height*.5,z+v*.6],[x-u*.6,y+height*.5,z-v*.6],0x71634f)
  for(let i=0;i<2;i++)
    spray(d,tile,x,z,y+height*.62,width*1.05,height*.76,angle+i*Math.PI/2,(i?-.3:.3)*width,tint(tone,.86+r()*.22),i===1)
  roundCrown(d,start,x,z,y+height*.6,width,height*.76)
}
export function parkTrees(ctx){
  const key=ctx.ix+','+ctx.iz,planted=nordstadt[key]??innerCity.tiles[key]??albtal.tiles[key]??ettlingen.trees[key]
  if(planted){
    // Use the existing low-detail tree batches. A separate seed leaves
    // parked cars and roadside vegetation unchanged after each import.
    const extra={...ctx,r:random(1+Math.abs(ctx.ix*65536+ctx.iz))}
    for(const [x,z,form] of planted){
      if(form&4){
        // An open pit in the asphalt or paving.
        const drop=ctx.drop?.(x/10,z/10)??0
        ctx.b.bar([x/10,.03-drop,z/10],[x/10,.055-drop,z/10],.75,0x776b50,S.lawn,8)
      }
      if(form&8){
        // Slim crowns: the young trees in the boulevard and the columnar
        // maples beside the Alb valley line.
        const height=5+extra.r()*1.2,drop=ctx.drop?.(x/10,z/10)??0
        ctx.b.bar([x/10,-drop,z/10],[x/10,height*.62-drop,z/10],.075,0x786855,0,5,.04)
        tree(extra,x/10,z/10,height,1.9+extra.r()*.5,false,false)
        continue
      }
      const height=8+extra.r()*6
      tree(extra,x/10,z/10,height,4.6+extra.r(),!!(form&1),!!(form&2))
    }
    return
  }
  if((ctx.ix===-16||ctx.ix===-15)&&ctx.iz===-4){
    entenfangFoliage(ctx)
    return
  }
  const allee={...ctx,r:random(1+Math.abs(ctx.ix*65536+ctx.iz))}
  for(const {x,z,height,width,pine,near,grove} of alleeTrees(ctx.ix,ctx.iz)){
    if(grove&&!pine)groveTree(allee,x,z,height,width)
    else tree(allee,x,z,height,width,pine,near)
  }
}

export function kuehlerKrugTrees(ctx){
  for(const [x,z] of kuehlerKrugWoods(ctx.ix,ctx.iz)){
    const u=x-ctx.ix*192,v=z-ctx.iz*192
    const seed=(Math.imul(Math.round(x),73856093)^Math.imul(Math.round(z),19349663))>>>0
    const height=10+seed%35/10,width=7.2+(seed>>>8)%20/10
    const angle=(seed%628)/100,y=ctx.drop?-ctx.drop(u,v):0
    const tone=greens[(seed>>>16)%greens.length],start=ctx.d.p.length
    for(let i=0;i<2;i++)
      spray(ctx.d,i?'leaves':'oak',u,v,y+height*.5,width,height,angle+i*Math.PI/2,0,tone,i===1)
    roundCrown(ctx.d,start,u,v,y+height*.55,width,height)
  }
}

// A modelled flight of stairs takes the place of its flat road polygon.
// Leave its footprint clear of inferred trees as well as the road itself.
const stepTiles=new Map()
for(const bridge of riverBridges){
  for(const {points} of bridge.stairs||bridge.road?.steps||bridge.quay?.stairs||[]){
    const path=bridgePath(points)
    const x=points.map(p=>p[0]),z=points.map(p=>p[1])
    for(let i=Math.floor((Math.min(...x)-2)/192);i<=Math.floor((Math.max(...x)+2)/192);i++){
      for(let j=Math.floor((Math.min(...z)-2)/192);j<=Math.floor((Math.max(...z)+2)/192);j++){
        const key=i*65536+j
        if(!stepTiles.has(key))stepTiles.set(key,[])
        stepTiles.get(key).push(path)
      }
    }
  }
}
// The woodland survey knows water areas, but not the narrower rivers and streams.
function inStream(streams,x,z,margin){
  return !!streams?.some(({points,r})=>points.some((b,i)=>{
    if(!i)return false
    const a=points[i-1],u=b.x-a.x,v=b.y-a.y
    const t=Math.max(0,Math.min(1,((x-a.x)*u+(z-a.y)*v)/(u*u+v*v||1)))
    return Math.hypot(x-a.x-t*u,z-a.y-t*v)<r+margin
  }))
}
export function woodland(ctx,ix,iz,read) {
  const {d,r}=ctx
  const steps=stepTiles.get(ix*65536+iz)
  // Each pair of bits encodes an empty cell, a foreground or background
  // tree, or scrub. Reproduce the jitter used for collision tests in Python.
  for(let i=0;i<576;i+=4){
    let bits=read.byte()
    for(let j=i;bits;j++,bits>>=2){
      const kind=bits&3
      if(!kind)continue
      const u=Math.floor(j/24),v=j%24
      const h=Math.imul(ix*24+u,73856093)^Math.imul(iz*24+v,19349663)
      const hash=Math.imul(h^(h>>>13),0x7feb352d)
      const x=u*8+4+((hash&255)-127.5)*.019,z=v*8+4+(((hash>>>8)&255)-127.5)*.019
      if(steps?.some(path=>path.project(ix*192+x,iz*192+z).distance<1.94)||
        roadTunnelPortalAt(ix*192+x,iz*192+z,kind===3?1.77:2.41)||
        inStream(ctx.streams,x,z,kind===3?.8:.4)||alleeTreeNear(ix*192+x,iz*192+z))continue
      if(kind===3){
        const color=pick(r,greens),a=r()*tau,height=1.38+r()*2.2
        const first=d.p.length,crowns=d.crowns?.length||0
        shrub(d,x,z,height,a,color)
        if(ctx.drop){
          const depth=ctx.drop(x,z)
          lower(d,first,depth)
          if(d.crowns)for(let k=crowns;k<d.crowns.length;k+=7)d.crowns[k+3]-=depth
        }
      }else{
        // Ease the near canopy into the same elevation-dependent forest
        // mix as terrain.js. Keep all positions from the woodland survey.
        const height=groundElevation(ix*192+x,iz*192+z)
        const t=Math.max(0,Math.min(1,(height-90)/455))
        const upland=t*t*(3-2*t)
        const pine=r()<.21+.58*upland
        const h=9.3+r()*9.7+upland*(pine?4.7:1.55)
        tree(ctx,x,z,h,pine?5+r()*2.6:7.8+r()*2,pine,kind===1,true)
      }
    }
  }
}

// Trees and diagonal parking between the tracks on the Hübschstraße approach.
export const huebschMedianTrees=[
  [-1691.55,-269.68,12.8,5.8],[-1736.54,-268.39,13.2,6],
  [-1781.54,-267.12,12.6,5.8],[-1881.24,-263.73,13,6],
  [-1921.28,-262.57,12.7,5.8],[-2001.26,-260.13,13.4,6],
  [-2061.06,-258.50,12.9,5.8],[-2091.03,-257.59,13.1,6],
  [-2120.98,-256.70,12.6,5.8]
]
export const huebschMedianCars=[
  [-1706.55,-269.24],[-1716.54,-268.96],[-1756.54,-267.83],
  [-1766.54,-267.54],[-1796.53,-266.67],
  [-1835.39,-265.25],[-1842.05,-265.09],[-1852.77,-264.83],
  [-1861.23,-264.61],[-1871.53,-264.36],
  [-1986.27,-260.57],[-2011.26,-259.83],[-2021.26,-259.54],
  [-2051.12,-258.77]
]
export const huebschParkingAngle=-Math.PI/4
export function medianObjects(ctx){
  if(ctx.iz!==-2||ctx.ix< -12||ctx.ix> -9)return
  const local=(x,z)=>[x-ctx.ix*192,z-ctx.iz*192]
  for(const [x,z,h,w] of huebschMedianTrees){
    if(Math.floor(x/192)!==ctx.ix)continue
    const [u,v]=local(x,z),drop=ctx.drop?.(u,v)??0
    ctx.b.bar([u,.035-drop,v],[u,.045-drop,v],.8,0x776b50,S.lawn,8)
    tree(ctx,u,v,h,w,false,true)
  }
  for(const [x,z] of huebschMedianCars){
    if(Math.floor(x/192)!==ctx.ix)continue
    const [u,v]=local(x,z),drop=ctx.drop?.(u,v)??0
    vehicle(ctx,frame(u,v,huebschParkingAngle,drop),true)
  }
}

function vehicle({b,d,r},q,detailed) {
  const color=pick(r,paint),estate=r()<.36
  const l=estate?2.31:1.99+r()*.24,w=.827+r()*.087
  const sill=.89+r()*.065,roof=(estate?1.58:1.45)+r()*.064
  const body=(u,y,v)=>q(u*l,y+.036,v*w)
  const shell=[]
  for(const [u,f,dy] of [[-1,.88,.015],[-.91,1,.045],[.68,1,0],[.94,.97,-.07],[1,.81,-.14]]){
    shell.push([body(u,.18,-f*.92),body(u,.335,-f),body(u,sill+dy-.086,-f),
      body(u,sill+dy,-f*.91),body(u,sill+dy,f*.91),body(u,sill+dy-.086,f),
      body(u,.335,f),body(u,.18,f*.92)])
  }
  b.loft(shell,color,S.paint)
  b.fan(shell[0],color,S.paint)
  b.fan(shell.at(-1),color,S.paint)
  const back=estate?-.88:-.69,tail=estate?-.71:-.441
  const glass=[body(back,sill+.017,-.922),body(back,sill+.017,.922),
    body(.55,sill-.003,.922),body(.55,sill-.003,-.922)]
  const top=[body(tail,roof-.064,-.744),body(tail,roof-.064,.744),
    body(.21,roof-.064,.74),body(.21,roof-.064,-.74)]
  const cap=top.map(([x,y,z])=>[x,y+.068,z])
  b.loft([glass,top],0x293d4d,S.window)
  b.loft([top,cap],color,S.paint)
  b.fan(cap,color,S.paint)
  // Recessed underbody, rubber sidewalls, rims and number plates.
  b.quad(body(-.85,.004,-.83),body(.85,.004,-.83),body(.85,.004,.83),body(-.85,.004,.83),0x343633,S.dark)
  for(const side of [-1,1]){
    for(const axle of [-.61,.62]){
      const x=l*axle,z=w*side
      const wheel=(u,y)=>q(x+u,.365+y,z*1.028)
      d.stamp('wheel',wheel(-.344,-.344),wheel(.344,-.344),wheel(.344,.344),wheel(-.344,.344),0xffffff,S.rubber)
      if(detailed){
        const tyre=(v,y)=>q(x+.19*side,y,z+v*side)
        b.quad(tyre(-.209,.033),tyre(.007,.033),tyre(.007,.408),tyre(-.209,.408),0x191c1d,S.rubber)
      }
    }
    const lamp=(u,y,c)=>b.quad(body(u,y,.34*side),body(u,y+.041,.826*side),
      body(u,y+.171,.807*side),body(u,y+.118,.365*side),c,S.paint)
    lamp(1.004,.502,0xd8e3e7)
    lamp(-1.004,.584,0xb3221d)
    const panel=(v,y)=>q((l+.014)*side,y,v)
    d.stamp('plate',panel(-.25,.354),panel(.25,.354),panel(.25,.478),panel(-.25,.478))
    if(!detailed)continue
    for(const [u,v] of [[back,tail],[-.083,-.096],[.55,.21]]){
      const p=(x,y,k)=>body(x,y,k*side)
      b.quad(p(u-.021,sill,.943),p(u+.021,sill,.943),p(v+.02,roof,.758),
        p(v-.02,roof,.758),v===-.096?0x222729:color,S.paint)
    }
    b.quad(body(-.797,.302,side*1.005),body(.77,.302,side*1.005),
      body(.77,.356,side*1.005),body(-.797,.356,side*1.005),0x252728,S.rubber)
    beam(b,q,l*.39,sill+.12,w*side,.167,.112,.187,color,S.paint)
  }
  if(detailed){
    const nose=(v,y)=>q(l+.016,y,v)
    d.stamp('grille',nose(-.321,.545),nose(.321,.545),nose(.321,.704),nose(-.321,.704))
  }
}

function lamp(b,q,reach) {
  const pole=0x50575a,h=reach<.8?4.95:7.46
  b.bar(q(0,0,0),q(0,h,0),.077,pole,S.steel,5,.045)
  b.bar(q(0,0,0),q(0,.67,0),.11,0x454947,S.steel,5,.095)
  b.bar(q(0,h-.065,0),q(reach,h+.37,0),.048,pole,S.steel,4)
  beam(b,q,reach,h+.38,0,.68,.113,.303,pole,S.steel)
  beam(b,q,reach,h+.316,0,.596,.039,.269,0xffefd0,S.light)
}

function signal(b,q) {
  b.bar(q(0,0,0),q(0,3.55,0),.067,0x4d5650,S.steel,5)
  beam(b,q,0,2.885,0,.25,.968,.386,0x202723,S.rubber)
  for(let i=0;i<3;i++){
    const y=3.17-i*.288
    const light=[0x67332b,0x685029,0x51c48a][i]
    b.bar(q(-.124,y,0),q(-.164,y,0),.104,light,i===2?S.light:S.rubber,8)
    b.quad(q(-.127,y+.12,-.13),q(-.295,y+.098,-.13),q(-.295,y+.098,.13),q(-.127,y+.12,.13),0x1d2723)
  }
}

function streetMark(b,q,kind,width) {
  const y=.049,r=width*.5
  const stripe=(u0,u1,v0,v1)=>b.quad(q(u0,y,v0),q(u0,y,v1),q(u1,y,v1),q(u1,y,v0),0xeae7d9,S.asphalt)
  if(kind===ZEBRA){
    const n=Math.max(2,Math.round(width))
    for(let i=0;i<n;i++){
      const z=width*((i+.5)/n-.5)
      stripe(-1.83,1.83,z-.22,z+.22)
    }
  }else if(kind===CROSSING){
    for(let z=-r+.16;z<r-.26;z+=.91)for(const u of [-1.57,1.57])
      stripe(u-.106,u+.106,z,Math.min(r-.11,z+.48))
  }else stripe(-.236,.173,.1,r-.13)
}

// Some trees of the tile are a few metres off their registered position.
function registered({ix,iz},x,z){
  const key=ix+','+iz,row=(innerCity.moved[key]??albtal.moved[key])?.find(([a,b])=>Math.abs(a/10-x)<.06&&Math.abs(b/10-z)<.06)
  return row?[row[2]/10,row[3]/10]:[x,z]
}

// Rüppurrer Straße is built above the ordinary road. It has its own trees and
// parked cars; lamps and other objects of the tile stand on its surface.
function raised(ctx,kind,point){
  const at=ctx.ix===4&&ctx.iz>=0&&ctx.iz<4?onRueppurrer(ctx.ix*192+point.x,ctx.iz*192+point.y):null
  if(!at){
    const x=ctx.ix*192+point.x,z=ctx.iz*192+point.y
    const replaced=(kind===TREE||kind===PINE)&&(onBoulevard(x,z)||alleeTreeNear(x,z))
    return replaced?{...ctx,b:new Batch(),d:new Details()}:ctx
  }
  // Read and draw to nowhere, so the rest of the tile keeps its scenery.
  if(kind===TREE||kind===CAR)return {...ctx,b:new Batch(),d:new Details()}
  return {...ctx,drop:()=>-at.height}
}
export function rueppurrerStreet(ctx){
  const {b,d}=ctx,r=random(29+ctx.iz)
  addRueppurrer(ctx,{
    // A row of large trees close to the cab: simple crowns on a round trunk.
    tree(x,y,z,height,width){
      b.bar([x,y,z],[x,y+height*.6,z],Math.min(.3,height*.019),0x786855,0,6,.1)
      tree({...ctx,r,drop:()=>-y},x,z,height,width,false,false)
    },
    car(x,y,z,angle){vehicle({b,d,r},frame(x,z,angle,-y),false)}
  })
}

export function roadsideObject(ctx,kind,point,read) {
  ctx=raised(ctx,kind,point)
  const {x,y:z}=point
  const {b}=ctx
  if(kind===TREE || kind===PINE){
    const height=read.byte()/10,crown=read.byte()
    const [u,v]=registered(ctx,x,z)
    tree(ctx,u,v,height,(crown&127)/10,kind===PINE,!(crown&128))
    return
  }
  const angle=read.byte()*tau/256
  const drop=kind===SIGNAL?signalDrop(ctx.ix*192+x,ctx.iz*192+z,angle):
    ctx.drop?.(x,z,kind!==CAR&&kind!==BENCH&&kind!==BIN)
  const q=frame(x,z,angle,drop)
  if(kind===CAR)vehicle(ctx,q,read.byte())
  else if(kind===LAMP){
    const reach=read.byte()/10
    if(globeLampAt(ctx,x,z))globeLamp(b,q)
    else lamp(b,q,reach)
  }
  else if(kind===SIGNAL)signal(b,q)
  else if(kind===BENCH){
    for(const side of [-1,1])beam(b,q,0,.242,side*.672,.45,.465,.067,0x4a4b42,S.steel)
    for(let i=-1;i<=1;i++)beam(b,q,i*.154,.497,0,.14,.065,1.76,0x976545)
    for(const y of [.68,.851])beam(b,q,-.234,y,0,.061,.142,1.76,0x926346)
  }else if(kind===BIN){
    b.bar(q(0,.053,0),q(0,.88,0),.165,0x43554a,S.paint,6,.193)
    b.bar(q(0,.879,0),q(0,.928,0),.208,0x2d3536,S.steel,6)
  }else{
    streetMark(b,q,kind,read.byte()/10)
    if(kind===ZEBRA||kind===CROSSING)(ctx.marked??=[]).push(point)
  }
}

// A crossing from the rail import, unless the tile already has it.
export function streetCrossing(ctx,{x,z,point,width,zebra}){
  if(ctx.marked?.some(p=>Math.hypot(p.x-x,p.y-z)<3))return
  streetMark(ctx.b,point,zebra?ZEBRA:CROSSING,width)
}

export function barrier(ctx,kind,h,points,at) {
  const {b,d}=ctx
  const hedge=kind===HEDGE,r=hedge?.29:.09
  const tone=hedge?0x7d9d4c:0xbab5a8
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i]
    if(kind===FENCE || hedge){
      const n=Math.ceil(a.lengthToNext/(hedge?3.9:3.2))
      const q=(j,y,u=0)=>{
        const t=j/n,k=1-t
        return [k*(a.x+a.nx*u)+t*(p.x+p.nx*u),y-k*(a.drop||0)-t*(p.drop||0),k*(a.y+a.nz*u)+t*(p.y+p.nz*u)]
      }
      for(let j=0;j<n;j++){
        d.stamp(hedge?'hedge':'rail',q(j,0),q(j+1,0),q(j+1,h),q(j,h),
          hedge?tone:0xb1b5b4,hedge?foliage:S.matte)
        if(hedge)d.stamp('hedge',q(j,h*.71,-r),q(j+1,h*.71,-r),q(j+1,h*.71,r),q(j,h*.71,r),tone,foliage)
      }
    }else{
      for(const side of [-r,r])b.quad(at(a,side,0),at(p,side,0),at(p,side,h),at(a,side,h),tone,S.concrete)
      b.quad(at(a,-r,h),at(p,-r,h),at(p,r,h),at(a,r,h),0xd6d2c4,S.concrete)
    }
  }

}

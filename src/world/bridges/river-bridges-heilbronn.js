import { S } from '../../rendering/geometry.js'
import { bridgePath } from './river-bridges-data.js'
import { lift } from './river-bridges-shapes.js'
import { flight } from './river-bridges-stairs.js'
import { theatreShip } from './river-bridges-heilbronn-ship.js'
import { oneManHouse } from './river-bridges-heilbronn-house.js'
import { reliefDrop } from '../terrain/relief.js'

// The regional building archive treats both the theatre barge and the
// sculpture on the island as residential blocks. Match only these outlines.
const blocks=[
  [9,[19.7,112.85,20,110.8,31.7,82.4,32.9,80.75,34.6,79.3,36.6,80.1,
    36.75,82.35,36.45,84.35,27.95,105.05,27.3,106.65,24.75,112.8,
    23.55,114.45,22.1,115.3,20.85,115.5,20.1,114.5]],
  [6.4,[.4,79.75,1.1,74.3,6.45,74.95,5.75,80.45]]
]
export function suppressRiverFootprint(ix,iz,height,coords){
  return ix===311&&iz===-80&&blocks.some(([h,ring])=>h===height&&ring.length===coords.length&&
    ring.every((v,i)=>v===coords[i]))
}

const island=7.57-11.5,road=11.45-11.5
const steel=0x46525b,kerb=0xbcbab2

// Two haunched spans, one per arm of the Neckar, on either side of
// the gallery. The mapped bridge outline widens at the west abutment.
// https://www.karl-gotsch.de/Album/Neckar4.htm
function deck(b){
  const {bridge}=b,pt=b.on(bridge)
  const [a,c,d,e]=[4.61,36.59,66.27,99.57]
  for(const s of [a,c,d,e]){
    const bottom=b.foundation(s,9.1,1.52,4.92)
    b.member(pt(s,-9.16,(bottom-.668)/2),pt(s,9.16,(bottom-.668)/2),1.854,-bottom-.668,0x897d70,S.concrete)
  }
  for(const [u,v]of [[a,c],[d,e]]){
    const y=t=>-.675-.136-.455*(2*t-1)**2
    for(let i=0;i<16;i++){
      const lo=i/16,hi=(i+1)/16,k=u+(v-u)*lo,l=u+(v-u)*hi
      b.member(pt(k,0,y(lo)),pt(l,0,y(hi)),18.74,-2*(y(lo)+.49),0x77776f,
        S.concrete,18.74,-2*(y(hi)+.49))
    }
  }
  const edge=(s,d)=>pt(s,d<0?-11.04:11.177-.017*s,road+.025)
  const breaks=[[7.71,42.15],[44.84,62.93],[65.683,102.71]]
  for(const side of [-1,1]){
    const intervals=side<0?[[-5.82,102.99]]:breaks
    for(const [u,v]of intervals){
      const left=edge(u,side),right=edge(v,side)
      b.member(lift(left,-.277),lift(right,-.277),.302,.569,kerb,S.concrete)
      b.rails(left,right,steel,{height:1.074,pitch:1.817,dense:true})
    }
    for(const s of [15.32,38.84,69.07,92.593]){
      const p=edge(s,side)
      b.bar(p,lift(p,4.296),.097,steel,S.steel,8,.074)
      b.bar(lift(p,4.244),lift(p,4.53),.091,0xf5ebce,S.light,10,.187)
      b.bar(lift(p,4.533),lift(p,4.605),.226,steel,S.steel,10)
    }
  }
}

function stair(b,path,count){
  const end=path.sample(path.length)
  const road=-.05+b.grade.height(...end)-b.heightAt(...end)
  const pt=b.on(path),h=(island+road)/2,w=2.152
  const a=path.length*.48,c=a+.858
  const l=pt(0,0,island),p=pt(a,0,h),q=pt(c,0,h),r=pt(path.length,0,road)
  flight(b,l,p,count,w)
  flight(b,q,r,count,w)
  b.member(lift(p,-.121),lift(q,-.121),w+.13,.274,steel)
  const u=pt(path.length+1.528,0,road)
  b.member(lift(r,-.19),lift(u,-.19),w+.12,.331,0xb4afa2,S.concrete)
  for(const d of [-1,1]){
    const x=(w*.5+.009)*d
    b.rails(pt(a,x,h+.121),pt(c,x,h+.121),steel,{height:.977,dense:true})
    b.rails(pt(path.length,x,road+.106),pt(path.length+1.51,x,road+.106),steel,{height:.989,dense:true})
  }
  b.member(pt(a-.826,0,island-.103),pt(a-.826,0,h-.533),1.52,.981,0x87847a,S.concrete)
}

function gallery(b,quay){
  const ring=quay.gallery.outline
  b.slab(ring,-.593,3.54,0x8a7567)
  const f=bridgePath([ring[11],ring[12]]),pt=b.on(f)
  const w=f.length/9
  for(let i=0;i<9;i++){
    const a=w*i,c=a+w
    const tone=i===3||i===4?0x7e7d6a:0x5e6868
    b.member(pt(a,.108,-2.262),pt(c,.108,-2.262),.102,3.253,tone,S.window)
    b.member(pt(a,.182,island),pt(a,.182,-.628),.093,.101,steel)
    b.member(pt(a,.184,-1.344),pt(c,.184,-1.344),.09,.088,steel)
    b.member(pt(a,.19,-2.961),pt(c,.19,-2.961),.093,.038,steel)
  }
  b.member(pt(-.45,.724,-1.339),pt(f.length+.49,.724,-1.339),1.51,.062,0xa9b8b8,S.glass)
  for(const [i,s]of [45.27,59.87].entries()){
    const v=b.on(b.bridge)(s,25.084+i*.65,island)
    b.bar(v,lift(v,.55),.476,0x595b5e,S.steel,16,.784)
    b.bar(lift(v,.54),lift(v,.747),.787,0x64676a,S.steel,16,.75)
    b.bar(lift(v,.747),lift(v,.832),.722,0x455b36,S.lawn,12,.698)
    b.bar(lift(v,.757),lift(v,2.1),.072,0x67543b,S.matte,6,.037)
    for(let j=0;j<7;j++){
      const a=5.28*j,x=Math.cos(a)*.496,z=Math.sin(a)*.496
      b.sphere(v[0]+x,v[1]+2.142+j*.08,v[2]+z,.624,.694,.632,0x69814c,S.lawn,6)
    }
  }
}

export function heilbronn(b){
  const {quay}=b.bridge
  deck(b)
  // Keep the island, waterfront gallery and barge level. Their bases
  // follow the lower surface, not the grade of the tram bridge above.
  const height=b.heightAt
  const drop=quay.stairs.reduce((sum,p)=>sum+reliefDrop(...p.points[0]),0)/quay.stairs.length
  const shift=-.18-drop-island
  b.heightAt=()=>shift
  const tip=quay.island.outline
  b.slab(tip,island,1.37,0xc0ad8e)
  for(let i=1;i<tip.length;i++){
    const a=tip[i-1],c=tip[i]
    const p=(u,y)=>b.world(u[0],island+y,u[1])
    b.member(p(a,-.168),p(c,-.168),.284,.267,0xa2a298,S.concrete)
    b.member(p(a,-.34),p(c,-.34),.663,.147,0x7d817c,S.concrete)
  }
  for(const {points,count}of quay.stairs)stair(b,bridgePath(points),count)
  gallery(b,quay)
  oneManHouse(b,quay.house.outline,island)
  const ship=quay.ship.outline
  const centre=ship.reduce(([x,z],[a,c])=>[x+a/ship.length,z+c/ship.length],[0,0])
  theatreShip(b,quay,-.19-b.drop(...centre))
  const landing=quay.piers[1].outline
  b.slab(landing,island-.09,.251,0x766650)
  for(const [x,z]of landing)b.bar(b.world(x,island-.89,z),b.world(x,island+.377,z),.106,steel,S.steel,7)
  b.heightAt=height
}

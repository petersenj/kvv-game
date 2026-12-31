import {Group} from 'three'
import {Batch,S,tint,random} from '../rendering/geometry.js'
import {reliefDrop} from './terrain/relief.js'

// The Marktbrunnen in Durlach, known as Liebesbrunnen: an octagonal basin
// with bronze panels, animals on its rim, and an embracing couple in a cage
// of vines on the pillar. Sizes are estimated from photos. Position ©
// OpenStreetMap contributors, 2026-12-31 (node 1447812835), EPSG:25832.
const centre=[5345.7,512],street=11.3
const stone=0x4d423c,edge=0x5c5049,patina=0x5f9486,leaf=0x74a596,bronze=0x35302d,gold=0xb08d45
const ring=(r,y,k=8)=>Array.from({length:k},(_,i)=>{
  const a=(i+.5)*2*Math.PI/k
  return [r*Math.sin(a),y,r*Math.cos(a)]
})
// Faces between two rings keep hard edges. Wound to face outwards.
function band(b,a,c,color,m=S.matte){
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length
    b.quad(a[i],a[j],c[j],c[i],color,m)
  }
}
const point=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

function basin(b){
  band(b,ring(3.05,-.2),ring(3.05,.14),edge);b.fan(ring(3.05,.14),0x6d6259)
  const lower=ring(2.02,.42),upper=ring(1.98,1.05)
  band(b,ring(2.12,.14),ring(2.12,.32),stone);band(b,ring(2.12,.32),lower,edge)
  band(b,lower,upper,stone)
  band(b,upper,ring(2.14,1.12),edge);band(b,ring(2.14,1.12),ring(2.14,1.22),stone)
  band(b,ring(2.14,1.22),ring(1.78,1.22),edge);band(b,ring(1.78,1.22),ring(1.78,.9),stone)
  b.fan(ring(1.78,1.04),0x24403f,S.glass)
  // A bronze panel with lines of writing on every side.
  for(let i=0;i<8;i++){
    const j=(i+1)%8,out=(i+1)*Math.PI/4,at=(t,h,d)=>{
      const p=point(point(lower[i],lower[j],t),point(upper[i],upper[j],t),h)
      return [p[0]+d*Math.sin(out),p[1],p[2]+d*Math.cos(out)]
    }
    b.quad(at(.13,.13,.02),at(.87,.13,.02),at(.87,.87,.02),at(.13,.87,.02),patina)
    for(let k=0;k<5;k++)b.quad(at(.2,.2+k*.13,.026),at(.8-(k*7%3)*.06,.2+k*.13,.026),at(.8-(k*7%3)*.06,.25+k*.13,.026),at(.2,.25+k*.13,.026),tint(patina,.7))
  }
}

function pillar(b){
  b.box(0,1.05,0,1,.9,1,edge)
  b.box(0,1.53,0,1.14,.08,1.14,stone)
  b.box(0,2.15,0,.66,1.2,.66,stone)
  b.box(0,2.78,0,.94,.08,.94,patina)
  for(let i=0;i<4;i++){
    const c=[1,0,-1,0][i],s=[0,1,0,-1][i],at=(u,y,v)=>[u*c+v*s,y,v*c-u*s]
    // Tracery, a gilded mask and the long bent spout below it.
    for(const u of [-1,1])b.bar(at(u*.22,1.65,.34),at(0,2.6,.34),.018,0x74382c,S.matte,4)
    b.quad(at(-.09,1.78,.345),at(.09,1.78,.345),at(.09,2.02,.345),at(-.09,2.02,.345),gold)
    const spout=[[0,1.84,.33],[0,1.95,.7],[0,1.94,1.05],[0,1.84,1.24]].map(p=>at(...p))
    for(let k=1;k<4;k++)b.bar(spout[k-1],spout[k],.035,bronze,S.matte,6,.03)
    b.bar(at(0,1.84,1.24),at(0,1.04,1.36),.012,0xcfe0e4,S.glass,4,.022)
  }
}

function vines(b){
  const rand=random(1998)
  const leaves=(p,q,n,r=.07)=>{
    for(let i=0;i<n;i++){
      const [x,y,z]=point(p,q,(i+rand())/n),a=rand()*6.283,h=r*(.7+rand()*.6),u=h*Math.cos(a),v=h*Math.sin(a),t=rand()*.08-.04
      b.quad([x-u,y,z-v],[x+v*.7,y-h*.7,z-u*.7],[x+u,y+t,z+v],[x-v*.7,y+h*.9,z+u*.7],rand()<.12?gold:tint(leaf,.75+rand()*.4))
    }
  }
  const rod=(p,q,r,n,r2=r)=>{b.bar(p,q,r,patina,S.matte,5,r2);if(n)leaves(p,q,n)}
  const top=5.0,corner=[[1,1],[1,-1],[-1,-1],[-1,1]]
  for(const [i,[u,v]] of corner.entries()){
    const [p,q]=corner[(i+1)%4]
    rod([u*.42,2.8,v*.42],[u*.33,top,v*.33],.045,18)
    rod([u*.33,top,v*.33],[p*.33,top,q*.33],.03,4)
    rod([u*.33,top-.42,v*.33],[p*.33,top-.42,q*.33],.014,3)
    // Lattice below the cornice and the steep spire above it.
    for(let k=0;k<4;k++){
      const at=(t,y)=>[(u+(p-u)*t)*.33,y,(v+(q-v)*t)*.33]
      b.bar(at(k/4,top-.42),at((k+1)/4,top),.008,patina,S.matte,3)
      b.bar(at((k+1)/4,top-.42),at(k/4,top),.008,patina,S.matte,3)
    }
    rod([u*.31,top,v*.31],[u*.02,6.35,v*.02],.025,12,.012)
    rod([u*.33,top,v*.33],[u*.35,top+.22,v*.35],.03,2,.008)
    for(const h of [.3,.6,.85]){const r=.31-.29*h/1.35;b.bar([u*r,top+h,v*r],[p*r,top+h,q*r],.01,patina,S.matte,3)}
    // Free tendrils beside the pillar
    rod([u*.36,1.6,v*.36],[u*.5,2.35,v*.5],.035,6,.03)
    rod([u*.5,2.35,v*.5],[u*.56,3.05,v*.56],.028,5,.008)
  }
  b.sphere(0,6.42,0,.13,.08,.13,patina,S.matte,6)
  leaves([0,6.3,0],[0,6.6,0],8,.11)
}

// The couple as simplified robed figures, lofted from ovals.
function couple(b){
  const figure=(s,h)=>{
    const rows=[[0,.2,.17,0],[.5,.17,.15,0],[.95,.16,.18,.02],[1.2,.12,.15,.03],[1.45,.13,.2,.05],[1.56,.07,.09,.07],[1.62,.055,.06,.08]]
    const rings=rows.map(([y,d,w,x])=>Array.from({length:9},(_,i)=>{
      const a=i*2*Math.PI/9
      return [s*(-.17+x)+d*Math.cos(a),2.82+y*h,s*.03+w*Math.sin(a)]
    }))
    b.loft(rings,bronze,S.matte)
    b.sphere(s*-.06,2.82+1.75*h,s*.07,.1,.135,.095,bronze,S.matte,7)
    for(const z of [-1,1]){
      b.bar([s*-.12,2.82+1.43*h,z*.19],[s*.06,2.82+1.18*h,z*.27],.05,bronze,S.matte,5,.042)
      b.bar([s*.06,2.82+1.18*h,z*.27],[s*.27,2.82+1.3*h,z*.1],.042,bronze,S.matte,5,.03)
    }
  }
  figure(1,1.07);figure(-1,1)
}

function animals(b){
  const y=1.22,at=(i,build)=>{
    const from=b.p.length,a=i*Math.PI/4+Math.PI/8,c=Math.cos(a),s=Math.sin(a)
    build()
    for(let k=from;k<b.p.length;k+=3){
      const x=b.p[k],z=b.p[k+2]+2.02
      b.p[k]=x*c+z*s;b.p[k+1]+=y;b.p[k+2]=z*c-x*s
    }
  }
  const c=0x59625c
  const blob=(x,y,z,w,h,d,color=c)=>b.sphere(x,y,z,w,h,d,color,S.matte,6)
  // Two hares, a raven, an owl and two hens.
  at(7,()=>{for(const s of [-1,1]){
    blob(s*.17,.13,0,.18,.14,.12);blob(s*.05,.27,.06,.09,.08,.075)
    for(const z of [-.03,.03])b.bar([s*.09,.31,.05+z],[s*.2,.45,.04+z*1.6],.028,c,S.matte,4,.012)
  }})
  at(1,()=>{
    blob(0,.24,0,.17,.11,.1,0x3d4342);blob(-.17,.33,0,.08,.075,.07,0x3d4342)
    b.bar([-.22,.33,0],[-.42,.3,0],.035,0x8a7a52,S.matte,4,.006);b.bar([.12,.24,0],[.36,.17,0],.06,0x3d4342,S.matte,4,.03)
    for(const z of [-.05,.05])b.bar([0,.16,z],[0,0,z],.012,c,S.matte,3)
  })
  at(3,()=>{blob(0,.2,0,.13,.2,.13);blob(0,.45,0,.11,.1,.1);for(const s of [-1,1]){blob(s*.045,.47,.085,.03,.03,.02,gold);b.bar([s*.14,.32,-.02],[s*.12,.02,-.08],.05,c,S.matte,4,.015)}})
  at(5,()=>{for(const s of [-1,1]){blob(s*.2,.17,0,.13,.11,.09);b.bar([s*.27,.2,0],[s*.32,.37,0],.05,c,S.matte,5,.035);b.bar([s*.1,.2,0],[s*.02,.34,0],.05,c,S.matte,4,.01)}})
}

export const fountainTile=(ix,iz)=>centre.every((v,i)=>Math.floor(v/192)===[ix,iz][i])
export function buildMarketFountain(mat){
  const root=new Group(),b=new Batch()
  root.name='Marktplatz Durlach · Marktbrunnen'
  root.position.set(centre[0],street-reliefDrop(...centre),centre[1])
  root.rotation.y=.03
  basin(b);pillar(b);vines(b);couple(b);animals(b)
  b.mesh(mat.main,root)
  return root
}

import { Details } from './scenery-atlas.js'
import { Batch,S,mix,random,tint } from '../rendering/geometry.js'

// The old walls on the far side of the Rhine valley railway. The railway is
// on the side -u of each of them.
const moss=0x66704f,soot=0x79776b,capping=0xb9b9ae
const ground=-.2,base=.3,half=.09,edge=.17
// Upper edges of the painted bands, as a share of the height above the base.
const bands=[0,.1,.24,.45,.7,.9,1]
// Metal cassettes have a dark joint every fifth of the height.
const ribs=[0,.03,.17,.2,.23,.37,.4,.43,.57,.6,.63,.77,.8,.83,.97,1]
const color=c=>tint(c,1)
const greens=[0x5d7a38,0x6d8a42,0x4e6c34,0x7b8f48]

// Smooth noise between 0 and 1 for a position along the wall.
const hash=n=>{
  const v=Math.sin(n*127.1+31.7)*43758.5453
  return v-Math.floor(v)
}
const noise=v=>{
  const i=Math.floor(v),t=v-i,k=t*t*(3-2*t)
  return hash(i)*(1-k)+hash(i+1)*k
}
const clamp=v=>Math.max(0,Math.min(1,v))

// Moss creeps up from the ballast. Rain carries dirt down from the capping.
const weathered=(paint,metal)=>(s,t)=>{
  const damp=clamp(1.15-t/(.12+.4*noise(s*.23)))
  const streak=noise(s*1.7+400)**2*clamp(1.2-(1-t)/(.25+.75*noise(s*.31+90)))
  const joint=metal&&Math.abs(t*5-Math.round(t*5))<.01?.6:1
  const patch=joint*(.86+.14*noise(s*.4+3*t+700))
  return mix(mix(tint(paint,patch),color(soot),.5*streak),color(moss),.8*damp)
}

// How far the ivy covers the wall here: 0 on bare stretches, 1 up to the top.
const growth=s=>clamp((noise(s*.045+50)*.65+noise(s*.21+9)*.35-.44)*3.6)

function strip(b,rows,low,high,u,shade,metal){
  const levels=metal?ribs:bands,n=b.p.length/3,k=levels.length
  for(const [i,q]of rows.entries()){
    for(const t of levels)b.vertex([q.x+u*q.nx,q.rail+low+t*(high-low),q.z+u*q.nz],shade(q.s,t),metal?S.matte:S.concrete)
    if(i)for(let j=1;j<k;j++){
      const a=n+(i-1)*k+j,c=n+i*k+j
      b.idx.push(a-1,c-1,c,a-1,c,a)
    }
  }
}

function sprays(d,rand){
  const pick=()=>tint(greens[Math.floor(rand()*greens.length)],.82+rand()*.36)
  const tile=()=>rand()<.55?'leaves':'oak'
  // u is the offset from the wall at the lower and at the upper edge.
  return (q,r,low,high,u,v)=>{
    const l=Math.hypot(q.nx,q.nz),x=q.nx/l,z=q.nz/l
    const p=(w,y,o)=>[q.x+o*x-w*z,q.rail+y,q.z+o*z+w*x]
    d.stamp(tile(),p(-r,low,u),p(r,low,u),p(r,high,v),p(-r,high,v),pick(),22,rand()<.5)
  }
}

function foliage(d,rows,top,rand){
  const spray=sprays(d,rand)
  for(const q of rows){
    const g=growth(q.s)
    if(g>0){
      const reach=ground+.5+g*(top-ground-.2)
      // Overlapping sprays climb from the foot to the crest.
      for(let y=ground-.15;y<reach-.4;y+=.62){
        const h=.95+rand()*.75,r=.5+rand()*.45
        spray(q,r,y,Math.min(y+h,top+.35),-.16-rand()*.2,-.13-rand()*.1)
      }
      if(g>.72){
        const r=.6+rand()*.5
        spray(q,r,top-.75-rand()*.5,top+.18+rand()*.3,-.3-rand()*.15,-.02)
        spray(q,r,top-.3,top+.3+rand()*.4,.2,.05)
      }
    }
    // Brambles and seedlings at the foot, also along the bare stretches.
    if(rand()<.16+.3*g){
      const h=.5+rand()*.75
      spray(q,.4+rand()*.5,ground-.4,ground+h,-.3-rand()*.25,-.4-rand()*.35)
    }
  }
}

function wornWall(b,d,{colour,metal,height,runs}){
  // Paint is brighter than the raw concrete that its surface is made for.
  const paint=tint(colour,metal?1.15:1.4),shade=weathered(paint,metal)
  const top=ground+height
  let s=0
  for(const run of runs){
    // Columns half a metre apart carry the changing colours.
    const rows=[]
    for(const [i,q]of run.entries()){
      const p=run[i-1]
      if(!p){rows.push({...q,s});continue}
      const length=Math.hypot(q.x-p.x,q.z-p.z),n=Math.max(1,Math.round(length/.5))
      for(let k=1;k<=n;k++){
        const t=k/n,row={s:s+length*t}
        for(const key of ['x','z','nx','nz','rail'])row[key]=p[key]+(q[key]-p[key])*t
        rows.push(row)
      }
      s+=length
    }
    const at=(q,u,y)=>[q.x+u*q.nx,q.rail+y,q.z+u*q.nz]
    for(const u of [-half,half])strip(b,rows,base,top,u,shade,metal)
    const slab=(u,low,high,colourAt)=>{
      for(let i=1;i<run.length;i++){
        const a=run[i-1],c=run[i],tone=colourAt(i)
        for(const v of [-u,u])b.quad(at(a,v,low),at(c,v,low),at(c,v,high),at(a,v,high),tone,S.concrete)
        b.quad(at(a,-u,high),at(c,-u,high),at(c,u,high),at(a,u,high),tone,S.concrete)
        b.quad(at(a,-u,low),at(c,-u,low),at(c,u,low),at(a,u,low),tone,S.concrete)
      }
      for(const q of [run[0],run.at(-1)])
        b.quad(at(q,-u,low),at(q,u,low),at(q,u,high),at(q,-u,high),colourAt(0),S.concrete)
    }
    slab(edge,-.7,base,i=>mix(color(0x8d8f84),color(moss),.5*hash(i+7)))
    slab(edge,top,top+.1,i=>mix(color(capping),color(moss),.55*hash(i+71)))
    // Pillars every four metres divide the wall into panels.
    for(const [i,q]of run.entries()){
      if(i%2&&i<run.length-1)continue
      const l=Math.hypot(q.nx,q.nz),x=q.nx/l,z=q.nz/l
      const p=(u,w,y)=>[q.x+u*x-w*z,q.rail+y,q.z+u*z+w*x]
      const r=edge-.02,w=.16,tone=tint(paint,.8+.14*hash(i+500))
      const low=mix(tone,color(moss),.6)
      for(const [a,c]of [[[-r,-w],[-r,w]],[[r,-w],[r,w]],[[-r,-w],[r,-w]],[[-r,w],[r,w]]]){
        const n=b.p.length/3
        for(const [y,t]of [[base,low],[base+.8,tone],[top,tone]])
          for(const v of [a,c])b.vertex(p(...v,y),t,S.concrete)
        for(const k of [n,n+2])b.idx.push(k,k+1,k+3,k,k+3,k+2)
      }
    }
    foliage(d,rows.filter((_,i)=>i%2===0),top,random(1+Math.round(Math.abs(rows[0].z*100+rows[0].x))))
  }
}

// A dense, untrimmed hedge. A dark core closes the gaps between the leaves.
function wildHedge(b,d,{height,runs}){
  const rand=random(3373),spray=sprays(d,rand)
  let s=0
  for(const run of runs){
    const rows=run.map((q,i)=>{
      if(i)s+=Math.hypot(q.x-run[i-1].x,q.z-run[i-1].z)
      const top=ground+height*(.84+.26*noise(s*.21+30))
      const at=(u,y)=>[q.x+u*q.nx,q.rail+y,q.z+u*q.nz]
      return {...q,top,ring:[at(-.42,-.7),at(-.5,1.2),at(-.26,top-.45),at(.26,top-.45),at(.5,1.2),at(.42,-.7)]}
    })
    b.loft(rows.map(q=>q.ring),0x2c3d20,22,false)
    for(const q of [rows[0],rows.at(-1)])b.fan(q.ring,0x2c3d20,22)
    for(let i=1;i<rows.length;i++)for(let k=0;k<4;k++){
      const p=rows[i-1],c=rows[i],t=(k+rand()*.7)/4,q={}
      for(const key of ['x','z','nx','nz','rail','top'])q[key]=p[key]+(c[key]-p[key])*t
      for(const side of [-1,1]){
        for(let y=ground-.4;y<q.top-.7;y+=side<0?.62:.95){
          const out=.5+rand()*.24
          spray(q,.62+rand()*.45,y,y+1.05+rand()*.5,side*out,side*(out-.12+rand()*.1))
        }
        spray(q,.6+rand()*.4,q.top-.95,q.top+rand()*.35,side*(.42+rand()*.15),side*.06)
      }
    }
  }
}

// The walls are built relative to the point x,z.
export function wornWalls(group,mat,walls,x,z){
  const b=new Batch(),details=new Details()
  const local=q=>({...q,x:q.x-x,z:q.z-z})
  for(const wall of walls){
    const draw=wall.kind==='hedge'?wildHedge:wornWall
    draw(b,details,{...wall,runs:wall.runs.map(rows=>rows.map(local))})
  }
  b.mesh(mat.main,group)
  details.finish(mat,group)
}

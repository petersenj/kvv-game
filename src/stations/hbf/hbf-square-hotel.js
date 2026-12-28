import * as T from 'three'
import { Batch, S, canvas, tint } from '../../rendering/geometry.js'

// Bahnhofplatz 2. Street corners and roof hips from Stadt Karlsruhe LoD2
// bldg_DEBWL51140001wwQ, aligned with OSM way 90983330. The municipal mesh
// supplies the building volume. Only its three public elevations are dressed.
const garden=[272.84,882.50], north=[254.85,901.83], south=[268.60,937.54], post=[301.25,925.06]
const cream=tint(0xfff0d7,1.08), stone=0xe1bb8a, sand=0xf5d5ad, trim=0xbb9067
const iron=0x493e36, white=0xfffaeb, slate=0x545861, brass=0xe0b75b
const paving=.13
const guestRoom=21 // Occupied rooms and partly drawn blinds in materials.js

// Work with a ruler along each wall. Positive depth always faces the street.
// The three elevations share one stone batch, one glass batch and one sign map.
class Elevation extends Batch {
  align([x,z],[endX,endZ]){
    this.x=x;this.z=z;this.depth=0
    this.width=Math.hypot(endX-x,endZ-z)
    this.c=(endX-x)/this.width;this.s=(endZ-z)/this.width
  }
  point(u,y,d){
    d+=this.depth
    return [this.x+u*this.c-d*this.s,y,this.z+u*this.s+d*this.c]
  }
  vertex([u,y,d],color,m){super.vertex(this.point(u,y,d),color,m)}
  face(x,y,z,w,h,color,m=S.matte){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2
    this.quad([l,b,z],[r,b,z],[r,t,z],[l,t,z],color,m)
  }
  // Mitred reveals also cast a narrow shadow on the glass at oblique angles.
  reveal(x,y,z,w,h,border,depth,color){
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,a=border,d=z+depth
    const inside=[[l,b,z],[r,b,z],[r,t,z],[l,t,z]]
    const outside=[[l-a,b-a,d],[r+a,b-a,d],[r+a,t+a,d],[l-a,t+a,d]]
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      this.quad(inside[i],inside[j],outside[j],outside[i],tint(color,[1.11,.79,.64,.94][i]))
    }
  }
}

function sash(b,x,y,z,w,h,variant,attic=false){
  const inner=w-.22,top=y+h/2,beam=attic?.31:.51
  const glass=[0x455b67,0x82919c,0x344653,0x536d78,0x2a4354,0x758790][variant%6]
  b.face(x,y,z,w+.28,h+.24,trim)
  b.reveal(x,y,z+.012,w,h,.14,.12,stone)
  b.face(x,y,z+.026,w,h,0x5d5043)
  b.face(x,y,z+.05,w-.07,h-.07,white)
  b.face(x,y,z+.067,inner,h-.20,glass,guestRoom)
  for(const sign of [-1,1]){
    if(variant%4===0)b.face(x+sign*inner*.39,y,z+.083,inner*.20,h-.24,0xb7b5aa)
    b.face(x+sign*inner*.255,top-.10-beam/2,z+.091,.029,beam,white)
  }
  b.face(x,y,z+.102,.064,h-.12,white)
  b.face(x,top-.10-beam,z+.11,w-.10,.076,white)
  b.box(x,y-h/2-.064,z+.08,w+.36,.117,.26,stone)
}

function fanlight(b,x,y,z,r,h,door=false){
  // Segmental stone surround. Nine individual voussoirs follow the arch.
  const arc=(a,dr,d)=>[x+Math.cos(a)*(r+dr),y+Math.sin(a)*(h+dr),d]
  const points=[]
  for(let i=0;i<=9;i++){
    const a=i*Math.PI/9
    points.push(arc(a,0,z))
    if(i===9)break
    const t=a+Math.PI/9
    b.quad(arc(a,0,z),arc(a,.15,z+.082),arc(t,.15,z+.082),arc(t,0,z),i%2?stone:sand)
  }
  b.fan(points,door?0x805739:0x495760,door?S.light:S.window)
  for(let i=-2;i<=2;i++){
    const hh=Math.sqrt(1-(i/3)**2)*h
    b.face(x+i*r/3,y+hh/2,z+.025,.044,hh,door?iron:white)
  }
}

function portal(b,g,x,wide,door,arcade){
  const w=Math.min(2.35,wide-.84),wood=door?0x513826:0xece7d8
  const base=door?paving:.81,h=3.62-base
  b.face(x,2.52,.092,w+.42,4.91,arcade?0xb39772:stone)
  b.face(x,base+h/2,.116,w+.18,h+.08,0x51412e)
  b.reveal(x,base+h/2,.137,w+.08,h,.15,.116,sand)
  b.face(x,base+h/2,.16,w,h,wood)
  b.face(x,base+h/2,.181,w-.22,h-.28,door?0x93603c:0x35424b,door?S.light:S.matte)
  if(door){
    for(const side of [-1,1]){
      const u=x+side*w*.25
      b.face(u,base+.29,.209,w/2-.20,.41,wood)
      b.face(u,2.94,.209,w/2-.20,.052,brass,S.light)
      b.box(x+side*.128,1.31,.298,.047,.53,.105,brass,S.steel)
    }
  }else{
    for(const side of [-1,1])b.face(x+side*w*.343,base+h/2,.211,w*.21,h-.30,0xb6ab99)
    if(arcade){
      b.face(x,2.577,.207,.04,.68,iron)
      b.face(x,2.269,.215,.481,.21,0xc1894e,S.light)
      b.face(x,2.148,.22,.533,.033,0xdbc38e,S.light)
    }
  }
  g.face(x,base+h/2,.232,w-.24,h-.27,0x5b717d,S.window)
  for(let i=-1;i<=1;i++)b.face(x+i*w*.245,base+h/2,.253,i===0?.092:.046,h-.08,wood)
  for(const y of [2.44,3.04])b.face(x,y,.256,w,.056,wood)
  b.box(x,3.495,.235,w+.20,.28,.16,wood)
  if(!door)b.box(x,.83,.21,w+.27,.12,.19,sand)
  fanlight(b,x,3.65,.18,w*.5,1.065,door)
}

function guard(b,x,y,z,width,height,count){
  const left=x-width/2,step=width/count
  for(const h of [.052,height])b.box(x,y+h,z,width,.045,.053,iron)
  for(let i=0;i<count;i++){
    const u=left+step*i
    b.face(u,y+height/2,z+.018,.031,height,iron)
    for(const sign of [-1,1]){
      const a=u+step*(sign>0?1:0),c=u+step*(sign<0?1:0)
      b.quad([a-.016,y+.07,z],[a+.016,y+.07,z],[c+.016,y+height,z],[c-.016,y+height,z],iron)
    }
  }
  b.face(left+width,y+height/2,z+.018,.031,height,iron)
}

function balcony(b,x){
  b.box(x,9.49,.574,2.03,.168,.93,stone)
  b.box(x,9.589,.59,2.105,.056,.96,sand)
  guard(b,x,9.61,1.01,1.98,.77,7)
  for(const sign of [-1,1]){
    for(const h of [9.671,10.38])b.box(x+sign*.99,h,.66,.041,.045,.724,iron)
    for(const d of [.37,.65])b.box(x+sign*.99,10,d,.03,.75,.03,iron)
    b.box(x+sign*.76,9.28,.448,.191,.29,.72,trim)
    b.box(x+sign*.76,9.13,.345,.148,.165,.54,stone)
  }
}

function pediment(b,x){
  const y=8.99
  const pt=(i,r,z)=>[x+r*Math.cos(i*Math.PI/10),y+r*.83*Math.sin(i*Math.PI/10),z]
  for(let i=0;i<10;i++){
    b.quad(pt(i,.57,.23),pt(i,.70,.285),pt(i+1,.70,.285),pt(i+1,.57,.23),trim)
    b.fan([[x,y,.218],pt(i,.57,.23),pt(i+1,.57,.23)],i%2?stone:sand)
  }
  b.box(x,y,.19,1.80,.112,.29,stone)
}

function ionicColumn(b,x){
  // Giant order across the two main floors, with flutes and paired volutes.
  const ribs=14
  const shaft=(a,y,r)=>[x+r*Math.sin(a),y,.30+r*Math.cos(a)]
  for(let i=0;i<ribs;i++){
    const a=Math.PI*(i/ribs-.5),t=a+Math.PI/ribs
    b.quad(shaft(a,6.42,.51),shaft(t,6.42,.51),shaft(t,12.37,.424),shaft(a,12.37,.424),i%2?stone:sand)
  }
  for(const [y,w,h] of [[6.263,1.125,.173],[6.4,1.11,.18],[6.58,1.02,.087],[12.33,.96,.095],[12.59,1.32,.154]]){
    b.box(x,y,.48,w,h,.745,sand)
  }
  for(const sign of [-1,1]){
    const u=x+sign*.416
    b.bar([u,12.48,.71],[u,12.48,.93],.202,stone,S.matte,10)
    b.bar([u,12.48,.94],[u,12.48,.97],.098,trim,S.matte,8)
  }
}

function dormer(b,x){
  b.face(x,18.05,-.415,1.93,1.84,slate)
  for(const sign of [-1,1]){
    const edge=x+sign*.958
    // Close the sloping cheeks all the way back into the measured hipped roof.
    b.quad([edge,17.14,-.38],[edge,17.14,-2.68],[edge,19.04,-2.68],[edge,18.97,-.38],0x434851)
  }
  b.box(x,19.01,-1.42,2.126,.165,2.52,0x343b44)
  b.box(x,19.105,-1.42,2.182,.062,2.54,0x747f85)
  sash(b,x,18.03,-.39,1.37,1.53,Math.round(x),true)
}

// The hotel letters, street names and two projecting signs occupy one atlas.
// The two sides of each hanging sign have independent, upright lettering.
function lettering(){
  const p=[],uv=[],indices=[]
  const cells=[
    [0,0,1024,128],[0,128,1024,128],[0,256,384,128],[384,256,640,128],
    [0,384,300,64],[0,448,300,64],[300,384,300,64],[600,384,164,128],[764,384,260,128]
  ]
  function sign(b,row,x,y,z,w,h,side=0){
    const i=p.length/3,[u,v,a,c]=cells[row]
    const l=(u+1)/1024,r=(u+a-1)/1024,lo=1-(v+c-1)/512,hi=1-(v+1)/512
    for(const [du,dv] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const offset=du*w/2
      p.push(...b.point(x+(side?0:offset),y+dv*h/2,z-side*offset))
    }
    uv.push(l,lo,r,lo,r,hi,l,hi)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function finish(group){
    if(typeof document==='undefined')return
    const map=canvas(1024,512,g=>{
      const words=['SCHLOSS HOTEL','SCHLOSS HOTEL','HOTEL','RESTAURANT',
        'Bahnhofplatz','Am Stadtgarten','Poststr.','SCHLOSS','Schwarzwald']
      g.textBaseline='middle'
      words.forEach((text,row)=>{
        const [x,y,w,h]=cells[row]
        g.save()
        g.translate(x,y)
        g.beginPath();g.rect(0,0,w,h);g.clip()
        if(row<4){
          g.font='bold 114px Georgia, serif'
          const advance=g.measureText(text).width+11*(text.length-1)
          g.translate(10,65);g.scale((w-24)/advance,1)
          const fill=g.createLinearGradient(0,-39,0,39)
          fill.addColorStop(0,'#ffec99');fill.addColorStop(.58,'#ecc158');fill.addColorStop(1,'#a36b1c')
          for(const letter of text){
            g.fillStyle='rgba(53,34,19,.86)';g.fillText(letter,4,8)
            g.fillStyle=row===1?'#302b23':fill;g.fillText(letter,0,0)
            g.translate(g.measureText(letter).width+11,0)
          }
        }else if(row<7){
          g.fillStyle='#192948';g.fillRect(2,2,w-4,h-4)
          g.textAlign='center';g.fillStyle='#f7f2e7';g.font='bold 41px Arial'
          g.fillText(text,w/2,h*.54,w-24)
        }else{
          const bar=row===7
          g.fillStyle='#f2eadc';g.strokeStyle=bar?'#30394b':'#325747';g.lineWidth=7
          g.beginPath();g.ellipse(w/2,h/2,w/2-7,h/2-7,0,0,2*Math.PI);g.fill();g.stroke()
          g.textAlign='center';g.fillStyle=g.strokeStyle;g.font='bold 29px Georgia, serif'
          g.fillText(text,w/2,47,w*.72)
          g.font=bar?'bold italic 39px Georgia, serif':'bold 31px Georgia, serif'
          g.fillText(bar?'BAR':'Stube',w/2,83,w*.67)
        }
        g.restore()
      })
    },true)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
    group.add(new T.Mesh(geo,material))
  }
  return {sign,finish}
}

function hangingSign(b,labels,x,street){
  const w=street?1.21:.91,d=street?1.68:1.04
  b.box(x,4.282,.298,.137,.945,.18,iron)
  b.bar([x,4.71,.319],[x,4.71,d+w*.56],.035,iron,S.matte,6)
  b.bar([x,3.98,.319],[x,4.69,d-.184],.025,iron,S.matte,6)
  for(const s of [-1,1]){
    const z=d+s*w*.216
    b.bar([x,4.39,z],[x,4.717,z],.017,iron,S.matte,5)
    labels.sign(b,street?8:7,x+s*.024,4.116,d,w,.726,s)
  }
}

function flag(b,x,colors,detail){
  const vertical=detail==='italy'
  const n=colors.length
  b.bar([x,6.32,2.064],[x,10.06,2.56],.039,iron,S.steel,6)
  b.sphere(x,10.06,2.56,.075,.075,.075,brass,S.steel,6)
  const cloth=(u,v)=>[x-.97*u+.12*v,9.98-2.31*v-.49*u,2.58+.21*u-.31*v+.135*Math.sin(u*11+v*1.65)]
  const cols=vertical?n*3:7,rows=vertical?4:n
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const u=i/cols,r=(i+1)/cols,v=j/rows,t=(j+1)/rows
    const canton=detail==='usa'&&i<4&&j<7
    b.quad(cloth(u,v),cloth(u,t),cloth(r,t),cloth(r,v),canton?0x2a4471:colors[vertical?Math.floor(i/3):j])
  }
  if(detail==='usa'){
    for(let j=0;j<9;j++)for(let i=0;i<6-j%2;i++){
      const [u,v,d]=cloth((i+.5+.5*(j%2))*.095,(j+.5)*.059)
      b.face(u,v,d+.04,.027,.032,white)
    }
  }else if(detail==='eu'){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      const [u,v,d]=cloth(.50+Math.cos(a)*.292,.441+Math.sin(a)*.13)
      const tip=j=>{
        const r=j%2?.023:.053
        return [u+r*Math.sin(j*Math.PI/5),v+r*Math.cos(j*Math.PI/5),d+.049]
      }
      for(let j=0;j<10;j++)b.fan([[u,v,d+.049],tip(j),tip(j+1)],0xffd12c)
    }
  }
}

function cafeTable(b,x){
  // The small tables sit in the gaps between the pillars and parking bays.
  const wood=0x875337,depth=.68
  b.bar([x,paving,depth],[x,.856,depth],.053,iron,S.steel,6)
  b.bar([x,.85,depth],[x,.911,depth],.31,wood,S.matte,12)
  b.bar([x,.91,depth],[x,1.064,depth],.06,cream,S.matte,6,.078)
  for(const s of [-1,1]){
    const seat=x+s*.689
    b.box(seat,.575,depth,.459,.071,.468,wood)
    b.box(seat+s*.21,.869,depth,.05,.29,.444,0xd7b785)
    for(const z of [depth-.195,depth+.195]){
      b.box(seat+s*.21,.61,z,.047,.98,.04,wood)
      b.box(seat-s*.187,.346,z,.039,.452,.039,wood)
    }
  }
}

function shrub(b,x,z,base=paving,k=1){
  const p=h=>[x,base+h*k,z]
  b.bar(p(0),p(.52),.234*k,0xac8061,S.matte,9,.337*k)
  b.bar(p(.47),p(.545),.353*k,0xc79973,S.matte,9)
  b.sphere(...p(.87),.405*k,.421*k,.405*k,0x597337,S.lawn,8)
}

function hotelEntrance(b,x){
  // Canvas tunnel, scalloped seams, red runner and tied-back side curtains.
  const end=5.81,r=1.38,h=2.88
  // Leave the covered car bay level with the parking surface.
  b.box(x,.145,.69,1.92,.026,1.11,0x933b32)
  const edge=(i,d,k=r)=>[x+Math.cos(i*Math.PI/14)*k,h+Math.sin(i*Math.PI/14)*k,d]
  const hoop=[]
  for(let i=0;i<14;i++){
    hoop.push(edge(i,end))
    b.quad(edge(i,1.76),edge(i+1,1.76),edge(i+1,end),edge(i,end),i%2?0xecdcc2:0xf1dfc4)
    for(const d of [2.91,3.83,4.75,5.67]){
      b.quad(edge(i,d,r+.012),edge(i+1,d,r+.012),edge(i+1,d+.025,r+.012),edge(i,d+.025,r+.012),0xb29975)
    }
  }
  hoop.push(edge(14,end))
  b.fan(hoop,0xf6e6c6)
  b.box(x,h-.16,end,2*r,.33,.057,0xe6cfab)
  for(const s of [-1,1]){
    const a=x+s*(r-.06)
    b.box(a,h-.16,(end+1.76)/2,.088,.33,end-1.76,0xe6cfab)
    b.bar([a,0,end-.24],[a,h,end-.24],.053,iron,S.steel,6)
    for(let i=-1;i<=1;i++){
      const u=a+i*.13
      const fabric=i?0xeedabb:0xc2a787
      b.quad([u-.085,h,end-.16],[u+.085,h,end-.16],[a+.09,1,end-.31],[a-.03,1,end-.31],fabric)
      b.quad([u-.06,.06,end-.14],[u+.06,.06,end-.14],[a+.09,1,end-.31],[a-.03,1,end-.31],fabric)
    }
    shrub(b,a,.818)
    shrub(b,x+s*1.445,6.06,.02,.78)
  }
}

// Ground-floor piers fit between all possible perpendicular bays in OSM
// parking way 100115952, even when the occupied subset changes on rebuild.
const piers=[0,3.14,6.04,8.94,11.84,14.73,17.63,20.53,23.43,26.33,29.19,32.06,34.96,38.266]
function arcade(b,labels){
  const count=piers.length-1,mid=b.width/2
  // The LoD2 volume includes the open gallery. Place the shortened gallery
  // outside its wall and keep the curb clear of the parked vehicles.
  b.box(mid,.065,.547,b.width+.70,.13,1.37,0xc5b6a4,S.concrete)
  b.box(mid,5.59,1.08,b.width+.68,1.10,2.28,sand)
  b.box(mid,6.088,1.106,b.width+.75,.12,2.41,trim)
  b.box(mid,6.227,1.11,b.width+.78,.17,2.47,stone)
  guard(b,mid,6.30,2.138,b.width,.69,count*9)
  for(let i=0;i<=count;i++){
    const x=piers[i]
    b.box(x,.668,1.853,.612,1.33,.68,0xb59c80)
    b.box(x,3.2,1.853,.568,3.76,.61,stone)
    for(let j=0;j<5;j++)b.face(x,1.696+j*.748,2.174,.565,.732,j%2?0xd4b68f:0xdcbf9a)
    b.box(x,5.025,1.853,.642,.19,.741,trim)
    b.box(x,5.59,2.211,.512,.91,.144,cream)
    b.reveal(x,5.59,2.29,.257,.613,.075,.048,sand)
    if(i<count){
      const w=piers[i+1]-x
      if(i%2===1){
        b.bar([x+w*.5,4.46,1.032],[x+w*.5,5.064,1.032],.021,iron,S.matte,5)
        b.sphere(x+w*.5,4.388,1.032,.178,.178,.178,0xffe6aa,S.light,7)
      }
    }
    if(i===0||i===count){
      const side=i===0?-1:1
      labels.sign(b,4,x,2.72,2.201,.73,.182)
      labels.sign(b,side<0?5:6,x+side*.307,2.72,1.86,.75,.182,side)
      for(const d of [.423,1.951]){
        b.box(x,6.62,d,.65,.59,.65,stone)
        b.bar([x,6.92,d],[x,7.53,d],.15,sand,S.matte,9,.333)
        b.sphere(x,7.54,d,.332,.277,.332,stone,S.matte,9)
        b.sphere(x,7.87,d,.122,.151,.122,sand,S.matte,7)
      }
      for(const y of [6.417,6.981])b.box(x,y,1.19,.052,.044,1.54,iron)
    }
  }
  const entrance=(piers[2]+piers[3])/2
  hotelEntrance(b,entrance)
  labels.sign(b,2,entrance,5.56,2.31,1.98,.533)
  const restaurant=(piers[9]+piers[10])/2
  labels.sign(b,3,restaurant,5.56,2.31,2.18,.451)
  labels.sign(b,3,restaurant,3.49,.348,1.72,.249)
  for(const i of [4,7])cafeTable(b,(piers[i]+piers[i+1])/2)
  for(const i of [1,5,8,9,11])shrub(b,piers[i],.79)
  flag(b,.70,[0x302a2b,0xc53e37,0xf2bd3f])
  flag(b,piers[2],[0xbc2a2a,0xf8c338,0xbc2a2a])
  flag(b,piers[4],[0x295ea5,0x295ea5,0x295ea5],'eu')
  flag(b,piers[7],[0xbf352d,0xf8eee0,0x244983])
  flag(b,piers[10],[0xbf392e,white,0x218761],'italy')
  flag(b,piers[12],Array.from({length:13},(_,i)=>i%2?white:0xb4323b),'usa')
}

function elevation(b,g,labels,a,end,count){
  b.align(a,end);g.align(a,end)
  const west=a===north,street=a===south,len=b.width,w=len/count,mid=len/2
  // On Poststraße the generic city mesh adds a shallow shop sign. Enclose
  // it behind the rusticated shop base without disturbing adjacent houses.
  b.depth=g.depth=street?.51:0
  b.box(mid,2.787,-.298,len+.086,5.589,.723,stone)
  if(street){
    b.box(mid,.071,-.056,len+.143,.142,.887,trim)
    b.box(mid,5.63,-.165,len+.165,.233,.972,sand)
  }
  const openings=west?piers:Array.from({length:count+1},(_,i)=>i*w)
  for(let i=0;i<openings.length-1;i++){
    const span=openings[i+1]-openings[i],x=openings[i]+span/2
    portal(b,g,x,span,west?(i===2||i===9):street&&i===8,west)
    if(street&&i%3!==1){
      const fabric=(s,j)=>[x+s*1.23,3.07+.56*Math.cos(j*Math.PI/10),.28+.99*Math.sin(j*Math.PI/10)]
      for(let j=0;j<5;j++)b.quad(fabric(-1,j),fabric(1,j),fabric(1,j+1),fabric(-1,j+1),0xf2e5cb)
      b.box(x,2.981,1.279,2.46,.218,.048,0xe2ceb2)
    }
  }
  if(!west)hangingSign(b,labels,(street?8:1)*w,street)
  b.depth=g.depth=0
  b.box(mid,10.92,-.06,len+.12,11.82,.252,cream)
  for(const [y,h,d,color] of [[.33,.53,.205,trim],[5.87,.33,.42,trim],[6.125,.23,.49,sand],
    [13.05,.96,.46,stone],[13.46,.16,.714,trim],[13.69,.251,.849,sand],[13.86,.078,.87,iron],
    [16.317,.25,.348,stone],[16.58,.294,.56,sand],[16.78,.14,.682,trim],[16.91,.132,.73,slate]]){
    b.box(mid,y,d*.39,len+Math.min(.62,d),h,d,color)
  }
  for(let i=0;i<count*5;i++)b.box((i+.5)*w/5,13.476,.531,.31,.158,.332,stone)
  for(let i=0;i<count;i++){
    const x=(i+.5)*w
    const start=street?3:2
    const colonnade=west?(i>=1&&i<=3)||(i>=8&&i<=10):i>=start&&i<count-start
    sash(b,x,7.712,.082,1.471,2.336,i)
    sash(b,x,11.172,.082,1.516,2.352,i+3)
    sash(b,x,15.061,.082,1.643,1.939,i+1,true)
    if(colonnade){
      balcony(b,x)
      if(west?[2,3,9,10].includes(i):i>start)ionicColumn(b,i*w)
    }else pediment(b,x)
    if(i>0&&i<count-1)dormer(b,x)
  }
  for(let i=0;i<=count;i++){
    const u=i===0?.244:i===count?len-.244:i*w
    b.box(u,15.117,.169,.48,2.458,.262,stone)
    for(let j=-2;j<=2;j++)b.face(u+j*.075,15.066,.312,.023,2.012,trim)
    b.box(u,16.187,.209,.548,.135,.252,trim)
  }
  if(west){
    for(const x of [4*w,8*w]){
      b.bar([x,6.29,.34],[x,16.79,.34],.067,trim,S.steel,7)
      for(const y of [6.82,10.11,13.191,15.77])b.box(x,y,.328,.229,.065,.208,iron)
    }
    arcade(b,labels)
    labels.sign(b,0,mid,12.994,.52,10.21,.999)
  }else{
    labels.sign(b,1,mid,13.065,.742,street?14.42:11.92,.84)
  }
}

function slateRoof(b,left,right,topLeft,topRight,color){
  // Narrow shadow lines follow the actual hip angles instead of wrapping a
  // rectangular texture across the corner. Use adjoining, non-overlapping rows.
  const row=(a,c,t)=>a.map((v,i)=>v+(c[i]-v)*t)
  const l=t=>row(left,topLeft,t),r=t=>row(right,topRight,t)
  const shadow=tint(color,.79)
  for(let i=0;i<24;i++){
    const start=i/24,lip=(i+.084)/24,end=(i+1)/24
    b.quad(l(start),r(start),r(lip),l(lip),shadow)
    b.quad(l(lip),r(lip),r(end),l(end),color)
  }
  b.bar(topLeft,topRight,.096,0x686b72,S.matte,6)
}

export function buildSquareHotel(mat){
  const group=new T.Group(),b=new Elevation(),glass=new Elevation(),labels=lettering()
  group.name='Schlosshotel · Bahnhofplatz 2'
  group.position.y=11.3
  const hips=[[272.45,892.86],[265.21,900.64],[264.73,903.86],[274.19,928.48],[290.08,922.40]]
  const eave=([x,z])=>[x,16.944,z],ridge=i=>[hips[i][0],24.503,hips[i][1]]
  b.align([0,0],[1,0])
  slateRoof(b,eave(garden),eave(north),ridge(0),ridge(1),slate)
  b.fan([eave(north),ridge(2),ridge(1)],0x51535b)
  slateRoof(b,eave(north),eave(south),ridge(2),ridge(3),slate)
  slateRoof(b,eave(south),eave(post),ridge(3),ridge(4),0x494e58)
  elevation(b,glass,labels,garden,north,8)
  elevation(b,glass,labels,north,south,12)
  elevation(b,glass,labels,south,post,11)
  // At the far clipping plane a depth bin can exceed the thickness of the
  // relief. Draw it after the LoD2 shell so equal depth still shows the hotel.
  b.mesh(mat.main,group).renderOrder=1
  glass.mesh(mat.glazing,group)
  labels.finish(group)
  return group
}

import { S, tint } from '../../rendering/geometry.js'
import { arch, brass, face, iron, ironwork, limestone, local, plant, plaster, print, putty, shadow, trim, urn } from './hbf-square-parts.js'

const white=[1.54,1.49,1.36], bronze=0x5c4331,glassBlue=0x344c61
const dormerTile=0xba6c46

// Slightly splayed stone reveals, with a bright edge on the left jamb.
function casing(b,x,y,z,w,h,depth,c){
  const ring=(r,k)=>[[x-w/2-r,y-h/2-r,z+k],[x+w/2+r,y-h/2-r,z+k],
    [x+w/2+r,y+h/2+r,z+k],[x-w/2-r,y+h/2+r,z+k]]
  const inner=ring(0,.01),outer=ring(.113,depth)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    b.quad(inner[i],inner[j],outer[j],outer[i],tint(c,[1.15,.85,.66,1][i]))
  }
}

function sash({b,art,detail},x,y,z,w,h,variant,balcony=false){
  const pane=variant%3===0?0x648698:variant%3===1?0x32465b:0x496579
  face(b,x,y,z,w+.33,h+.32,putty)
  face(b,x,y,z+.016,w+.114,h+.115,shadow)
  face(b,x,y,z+.042,w,h,white)
  face(b,x,y,z+.053,w-.166,h-.166,pane,S.glass)
  casing(b,x,y,z+.056,w,h,.107,limestone)
  const ht=h-.156
  for(const s of [-1,1])face(b,x+s*w*.301,y,z+.082,.034,ht,white)
  face(b,x,y,z+.098,.062,ht,white)
  for(const s of [-.209,.027,.207])
    face(b,x,y+h*s,z+.095,w-.11,s===.207?.089:.039,white)
  if(variant%4!==0){
    const l=ht*[.03,.22,.71,.12,.58,.33,.15,.4,.06,.94][variant%10]
    const q=(dx,dy)=>[x+dx*(w-.147),y+ht/2-dy,z+.129]
    detail.stamp('shutters',q(-.5,l),q(.5,l),q(.5,0),q(-.5,0),0xe2ddd1)
    face(b,x,y+ht/2-l,z+.154,w-.158,.042,0x928979)
  }
  const sill=y-h/2-.117
  b.box(x,sill,z+.067,w+.427,.133,.422,limestone)
  if(balcony){
    for(const s of [-1,1])b.box(x+s*w*.416,sill-.153,z+.094,.183,.189,.256,putty)
    ironwork(art,x,sill+.333,z+.272,w+.03,.558)
    b.box(x,sill+.617,z+.267,w+.09,.047,.07,iron,S.steel)
  }
}

function dormer(ctx,x,z,bottom,variant,depth=1.89,wide=1.32,h=1.79){
  const {b}=ctx
  const top=bottom+h,peak=top+.506,w=wide/2
  for(const s of [-1,1]){
    const side=x+s*w
    b.quad([side,bottom,z],[side,top,z],[side,top,z-depth],[side,bottom,z-depth],0x725947)
    const p=(u,y,v)=>[x+s*u,y,z-v]
    b.quad(p(0,peak,-.146),p(w+.138,top,-.146),p(w+.138,top,depth),p(0,peak,depth),0x554f48)
    b.quad(p(0,peak,-.146),p(w+.138,top,-.146),p(w+.138,top-.106,-.146),p(0,peak-.106,-.146),white)
  }
  b.fan([[x-w,top,z],[x+w,top,z],[x,peak,z]],white)
  b.fan([[x-w+.16,top+.041,z+.024],[x+w-.16,top+.041,z+.024],[x,peak-.176,z+.024]],0xc8bfae)
  b.box(x,top-.036,z+.041,wide+.094,.111,.134,plaster)
  face(b,x,bottom+h/2,z,wide,h,plaster)
  sash(ctx,x,bottom+h/2,z+.02,wide-.315,h-.313,variant)
}

function hotelSashRow(ctx,l,r,z,top,count,start){
  const {b}=ctx,w=r-l,mid=(l+r)/2,bay=w/count
  const cornice=top-2.43,h=cornice-6.006
  b.box(mid,6.006+h/2,z-.18,w,h,.356,plaster)
  b.box(mid,6.035,z-.13,w,.51,.63,limestone)
  b.box(mid,5.786,z-.055,w+.045,.118,.709,putty)
  b.box(mid,cornice-.074,z-.083,w+.15,.237,.655,trim)
  b.box(mid,cornice+.077,z+.077,w+.236,.118,.554,0x564f45)
  for(let i=0;i<count;i++){
    const x=l+bay*(i+.5)
    b.box(x-bay/2+.065,6.09+h/2,z,.138,h-.131,.136,white)
    sash(ctx,x,6.137+h*.495,z+.058,1.392,h*.633,start+i*3,true)
    if(i>0&&i<count-1)dormer(ctx,x,z+.152,cornice+.401,start+i*5,2.25)
  }
  b.box(r-.054,6.09+h/2,z,.114,h-.131,.136,white)
}

function mansard({b,detail},l,r,back,top,ridge,colour){
  // The actual survey has a single roof plane. Add the steep tiled skirt
  // below it, meeting the LoD2 hip a few centimetres above the old eaves.
  const skirt=[[l-.566,top-2.38,1.814],[r+.566,top-2.38,1.814],
    [r+.566,top-2.38,back-.761],[l-.566,top-2.38,back-.761]]
  const shoulder=[[l-.06,top+.136,.82],[r+.06,top+.136,.82],
    [r+.06,top+.136,back-.13],[l-.06,top+.136,back-.13]]
  const [u,v,a,c,height]=ridge
  const crown=[[u,height,a],[v,height,a],[v,height,c],[u,height,c]]
  const at=(p,q,t)=>p.map((n,k)=>n+(q[k]-n)*t)
  const tile=(a,e,f,g)=>{
    const count=Math.ceil(Math.hypot(a[0]-e[0],a[2]-e[2])/4.15)
    for(let i=0;i<count;i++)detail.stamp('roof',at(a,e,i/count),at(a,e,(i+1)/count),
      at(g,f,(i+1)/count),at(g,f,i/count),tint(colour,1.41))
  }
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    tile(skirt[i],skirt[j],shoulder[j],shoulder[i])
    tile(shoulder[i],shoulder[j],crown[j],crown[i])
    b.bar(skirt[i],skirt[j],.074,iron,S.steel,5)
    b.bar(shoulder[i],shoulder[j],.078,colour,S.matte,6)
    b.bar(skirt[i],shoulder[i],.069,colour,S.matte,6)
    b.bar(shoulder[i],crown[i],.069,colour,S.matte,6)
  }
}

// Recesses in the solid LoD2 ground floor. The dark back, sunlit shop
// display and reflective front pane sit at three different depths.
function storefront(ctx,x,z,w,index,door,shop='cafe'){
  const {b,glass}=ctx
  const frame=shop==='cafe'?white:0xbdb7a1
  face(b,x,2.4,z,w,4.87,bronze)
  face(b,x,2.351,z+.016,w-.143,4.652,0x152635,S.window)
  face(b,x,3.575,z+.031,w-.147,1.967,index%2?glassBlue:0x3f5154,S.glass)
  const opening=w-.267
  display(ctx,x,z+.061,opening-.018,shop,door,index)
  for(const s of [-1,1])b.box(x+s*opening*.5,2.326,z+.118,.083,4.756,.191,frame)
  for(const y of [.191,2.54,3.251,4.067])b.box(x,y,z+.134,opening,.085,.15,frame)
  for(const k of [-.26,0,.26])face(b,x+k*opening,3.606,z+.19,.056,2.065,frame)
  face(glass,x,1.379,z+.153,opening-.057,2.19,0x305b74,S.window)
  if(door){
    b.box(x,1.399,z+.198,.073,2.315,.096,frame)
    for(const s of [-1,1]){
      const u=x+s*.112
      b.bar([u,.89,z+.263],[u,1.391,z+.263],.024,brass,S.steel,5)
    }
  }else{
    b.box(x,.248,z+.145,opening,.452,.175,frame)
    b.box(x,.489,z+.169,opening+.136,.074,.283,putty)
  }
  b.box(x,2.41,z+.115,w*.59,.033,.026,0xffddb4,S.light)
}

function colonnade(ctx,l,r,count,z,top,arched=true){
  const {b}=ctx,step=(r-l)/count
  const pier=.532,h=arched?3.264:top-.783
  for(let i=0;i<=count;i++){
    const x=l+i*step
    b.box(x,top*.49,z-.345,pier,top+.085,.69,limestone)
    b.box(x,.197,z-.334,pier+.06,.641,.748,putty)
    b.box(x,h,z-.323,pier+.115,.126,.812,trim)
    b.box(x,h-.087,z-.313,pier+.066,.062,.741,putty)
    if(i===count||!arched)continue
    const radius=(step-pier)/2
    arch(b,x+step/2,z-.058,radius,h,top-.045,.414,plaster,putty)
  }
  b.box((l+r)/2,top-.013,z-.391,r-l+.609,.195,.871,trim)
  b.box((l+r)/2,top-.149,z-.345,r-l+.58,.078,.764,shadow)
  if(!arched)b.box((l+r)/2,top-.48,z-.426,r-l+.584,.652,.74,limestone)
}

function entrySign({b,art},x,z){
  b.box(x,5.296,z,3.012,.904,.181,putty)
  art.tile('tiergarten',380,120,(p,w,h)=>{
    p.fillStyle='#fffcf4';p.fillRect(0,0,w,h)
    print(p,'H O T E L',w/2,44,w*.87,'bold 61px Arial')
    print(p,'A M   T I E R G A R T E N',w/2,91,w*.87,'bold 28px Arial')
  })
  art.panel('tiergarten',x,5.297,z+.117,2.88,.844,S.light,[1,.985,.92])
  ironwork(art,x,6.209,z-.191,2.965,.632)
  b.box(x,6.53,z-.195,3.094,.055,.062,iron,S.steel)
}

function townHotel(ctx){
  const {b,art}=ctx
  // Bahnhofplatz 6, bldg_DEBWL51140001sVE. The recessed terrace and hotel
  // signs follow the current white Erste Fracht frontage, not the old pub.
  const l=-49.49,r=-28.85,top=13.22,step=(r-l)/6
  const names=['FUSSBALL LIVE','SPORT & EVENTS','ERSTE FRACHT','HOTEL','ERSTE FRACHT','BIERGARTEN']
  hotelSashRow(ctx,l,r,1.522,top,6,3)
  colonnade(ctx,l,r,6,2.04,5.77)
  for(let i=0;i<6;i++){
    const x=l+step*(i+.5)
    storefront(ctx,x,1.257,step-.22,i,i===3||i===0)
    b.box(x,3.138,2.103,2.632,.522,.171,0x645e51)
    art.label(names[i],x,3.139,2.206,2.594,.482,'#fffdf6','#23272c','bold 34px Arial')
    if(i===2||i===4)face(b,x,2.987,2.22,1.588,.02,iron)
    b.box(x-step/2,3.017,2.133,.176,.126,.159,iron)
    b.box(x-step/2,3.083,2.137,.13,.035,.119,0xffc28e,S.light)
    if(i===3||i===4){
      b.box(x-step/2,1.646,2.107,.419,.638,.071,brass)
      art.label('MENÜ',x-step/2,1.655,2.149,.375,.541,'#fff2dc','#403324','bold 11px Arial')
    }
  }
  // The corner portal is a single low bay with two large stone finials.
  colonnade(ctx,-52.95,l,1,2.039,5.77,false)
  storefront(ctx,-51.211,.946,3.371,3,true)
  entrySign(ctx,-51.217,2.083)
  for(const x of [-52.96,-49.49]){
    b.box(x,5.666,1.708,.69,.97,.692,putty)
    urn(b,x,6.1,1.7)
  }
  local(ctx,l,0,Math.PI/2,()=>{
    hotelSashRow(ctx,-20.56,1.51,.49,top,6,6)
    for(let i=0;i<5;i++){
      storefront(ctx,-18.845+i*3.411,.103,3.386,i,i===4)
      b.box(-20.546+i*3.411,2.821,.274,.343,5.825,.54,limestone)
    }
    b.box(-11.98,5.22,.215,17.13,1.36,.497,limestone)
    colonnade(ctx,-3.285,1.737,1,3.86,5.73,false)
    storefront(ctx,-.774,3.584,4.93,2,true)
    entrySign(ctx,-.765,3.898)
    for(const z of [-3.278,1.696])urn(b,z,6.051,3.549)
  })
  mansard(ctx,l,r,-20.565,top,[-42.47,-36.55,-6.2,-12.55,18.86],dormerTile)
  // Narrow upper dormers and the dining room doors along the garden.
  local(ctx,r,0,-Math.PI/2,()=>{
    hotelSashRow(ctx,-1.34,20.565,.476,top,6,4)
    colonnade(ctx,3.54,20.506,5,.823,5.763)
    for(let i=0;i<5;i++)storefront(ctx,5.237+i*3.393,.188,3.19,i,i===1||i===4)
  })
}

function easternWing(ctx){
  // The bookshop moved to Ebertstraße in 2025. Keep its pale timber
  // framing and the numbered corner pier, without the former tenant's sign.
  const l=26.87,r=46.76,top=13.937,step=(r-l)/6
  const {b,art}=ctx
  hotelSashRow(ctx,l,r,1.377,top,6,7)
  colonnade(ctx,l,r,6,1.903,5.781)
  for(let i=0;i<6;i++){
    const x=l+(i+.5)*step
    storefront(ctx,x,.954,step-.216,3+i,i===1||i===4,'closed')
    if(i<2){
      b.box(x,1.606,1.237,2.389,2.306,.076,0x39463d)
      art.label(i?'STADTGARTEN':'ZOO',x,1.973,1.291,2.175,.653,'#647840','#fff5d8','bold 39px Arial')
      face(b,x,1.211,1.289,2.184,.652,0x809365)
    }else{
      b.box(x,.467,1.243,2.678,.761,.084,0xd3ddd8)
      for(const s of [-1,0,1])face(b,x+s*.84,.473,1.298,.74,.454,0xafb9b5)
    }
  }
  colonnade(ctx,r,50.765,1,1.9,5.781,false)
  storefront(ctx,48.798,1.054,3.878,6,true,'closed')
  art.label('4',r,1.822,1.919,.271,.378,null,'#fffdf6','bold 57px Arial')
  local(ctx,r,0,-Math.PI/2,()=>{
    hotelSashRow(ctx,-1.358,14.734,.422,top,4,0)
    colonnade(ctx,-1.551,14.51,5,4.68,5.998,false)
    for(let i=0;i<5;i++)storefront(ctx,.053+i*3.213,4.286,3.144,i,i===1,'closed')
  })
  local(ctx,l,0,Math.PI/2,()=>{
    hotelSashRow(ctx,-14.73,1.342,.4,top,4,1)
  })
  mansard(ctx,l,r,-14.78,top,[34.08,39.49,-7.08,-7.254,19.587],0x835136)
}

function display(ctx,x,z,w,type,door,index){
  const {art,rand}=ctx
  const bar=type==='cafe'&&index%2
  const key=bar?'bar':'display-'+type
  art.tile(key,256,192,(p,W,H)=>{
    const gradient=p.createLinearGradient(0,0,0,H)
    gradient.addColorStop(0,'#262327')
    gradient.addColorStop(.4,type==='cafe'?'#573923':'#524539')
    gradient.addColorStop(1,'#2c3032')
    p.fillStyle=gradient;p.fillRect(0,0,W,H)
    const rect=(x,y,w,h,c)=>{p.fillStyle=c;p.fillRect(x,y,w,h)}
    const disc=(x,y,r,c)=>{
      p.fillStyle=c;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()
    }
    const goods=['#b85836','#e5ac5c','#d9deb9','#866339','#b59c76','#6c8c42','#c4d2da']
    for(let i=0;i<5;i++){
      const u=i*51+25
      rect(u,0,1.5,26,'#211d1a')
      const g=p.createRadialGradient(u,32,1,u,32,45)
      g.addColorStop(0,'#ffd2899f');g.addColorStop(1,'#e6b84900')
      rect(u-45,0,90,77,g)
      rect(u-10,23,20,6,'#ffe1a3')
      rect(u-12,21,24,4,'#46322d')
    }
    if(bar){
      for(let shelf=0;shelf<2;shelf++){
        const y=76+shelf*38
        rect(15,y,226,5,'#342119')
        rect(18,y+4,220,1,'#e7bd72')
        for(let i=0;i<18;i++){
          const x=19+i*12,h=12+rand()*9
          const hue=['#5f3019','#3a4727','#945426','#a36c2e'][Math.floor(rand()*4)]
          rect(x,y-h,8,h,hue);rect(x+2,y-h-6,4,7,hue)
          rect(x+1,y-10,6,6,'#efca8a');rect(x+1,y-h,1,h,'#ffdea67a')
        }
      }
      rect(0,125,256,7,'#ad7747')
      rect(0,132,256,60,'#462c1c')
      for(let i=0;i<5;i++){
        const x=25+i*51
        rect(x-3,148,6,44,'#1d1b19')
        rect(x-17,141,34,8,'#251d1c')
        rect(x-17,139,34,4,'#a35137')
      }
    }else if(type==='cafe'||type==='salon'){
      for(let j=0;j<3;j++){
        const u=19+78*j
        rect(u-7,54,67,65,'#251c18')
        rect(u-4,57,61,59,type==='cafe'?'#865033':'#a3ada8')
        if(type==='cafe'){
          rect(u,61,53,51,'#44352a')
          print(p,['BIER','KÜCHE','BAR'][j],u+26,74,45,'bold 11px Georgia','#efd9ac')
          for(let k=0;k<4;k++)rect(u+6,84+k*6,33+rand()*8,1.3,'#c9b48e')
        }
        rect(u-11,122,73,4,'#9b6b46')
        rect(u+7,105,19,21,'#2b2723')
        rect(u+12,125,4,44,'#42342b')
        rect(u+41,129,4,45,'#42342b')
      }
    }else if(type==='ice'){
      rect(13,96,230,60,'#bea47a');rect(16,99,224,40,'#91bac6')
      for(let i=0;i<11;i++)disc(29+i*20,129,9,goods[i%7])
      rect(12,138,232,3,'#e3e8cd')
      print(p,'gelato',127,68,124,'italic bold 37px Georgia','#ffd998')
    }else if(type==='closed'){
      for(let i=0;i<15;i++)rect(8,41+i*8,240,7,i%3?'#a69986':'#afa694')
      rect(99,99,47,51,'#dbcba9');rect(103,103,39,28,'#626841')
    }else if(type==='flowers'){
      const petals=['#ffce42','#f49067','#f14e44','#fcf0d0','#bb3267']
      for(let row=0;row<2;row++){
        const y=116+row*62
        rect(4,y,248,5,'#ab865a')
        for(let j=0;j<6;j++){
          const x=22+42*j,h=33+rand()*18
          for(let i=0;i<29;i++){
            const dx=(rand()-.5)*34,dy=rand()*(26-Math.abs(dx)*.54)
            p.strokeStyle=i%2?'#7b9646':'#496d37';p.lineWidth=2
            p.beginPath();p.moveTo(x,y-12);p.lineTo(x+dx,y-h+dy);p.stroke()
            disc(x+dx,y-h+dy,1+rand()*4,i<14?'#678338':petals[(j+row*2)%5])
          }
          rect(x-10,y-18,20,18,'#8e7463')
          rect(x-12,y-19,24,3,'#c0ab94')
          rect(x-7,y-14,4,12,'#b6987f')
        }
      }
    }else if(type==='hearing'){
      rect(12,48,232,114,'#abc8cc')
      rect(17,53,222,104,'#ecebdd')
      for(let i=0;i<44;i++){
        const h=4+rand()*31
        rect(21+i*4.86,90-h/2,2,h,'#3b8998')
      }
      print(p,'HÖRGERÄTE',128,130,165,'bold 22px Arial','#174358')
    }else if(type==='bulk'){
      // The grocery has rows of gravity dispensers above the glass jars.
      for(let j=0;j<2;j++){
        const y=48+j*58
        rect(12,y+36,232,5,'#b88c57')
        for(let i=0;i<14;i++){
          const u=16+i*16
          rect(u,y,13,35,'#c3c4b8')
          rect(u+1,y+3,11,30,goods[(i+j*3)%7])
          rect(u+1,y+17,11,8,'#f9f4d8')
          rect(u+1,y+27,11,8,'#211d19')
          rect(u+4,y+33,5,12,'#a9a9a2')
          rect(u+2,y,1,29,'#fff9dc96')
        }
      }
      for(let i=0;i<17;i++){
        rect(10+i*14,163,11,19,goods[i%7])
        rect(10+i*14,163,11,3,'#d7c387')
        rect(11+i*14,170,9,6,'#e3dbbf')
      }
    }
  })
  const lit=type==='cafe'||type==='ice',m=lit?S.light:S.matte
  const tone=lit?[1.08,1.02,.985]:[1.62,1.44,1.2]
  if(door){
    for(const s of [-1,1])art.panel(key,x+s*w*.365,1.371,z,w*.23,2.185,m,tone)
  }else art.panel(key,x,1.434,z,w,1.99,m,tone)
}

// Bahnhofplatz 8. The two column grids change at the corner by the flower
// shop. Keep the 12 upper bays aligned with the surveyed front wall.
function shops(ctx){
  const {b,art,detail}=ctx
  const l=-114.13,r=-74.56,bays=12,mid=(l+r)/2,step=(r-l)/bays
  const plasterOchre=[1.54,1.215,.805]
  const stores=[
    [0,2,'ZIEGLER','#f3eee1','#1c4862','hearing'],
    [2,2,'HAAR LEKIN','#423734','#faeecb','salon'],
    [4,2,'Royal Eis','#8e2427','#fff6cb','ice'],
    [6,3,'UNVERPACKT','#e8e5cb','#22452b','bulk'],
    [9,3,'Blumen Beetz','#20483a','#fff3c1','flowers']
  ]
  b.box(mid,11.576,.929,r-l,12.298,.445,plasterOchre)
  b.box(mid,5.396,1.121,r-l,.598,.506,putty)
  colonnade(ctx,l,r,bays,1.79,5.571)
  for(const [first,n,name,base,ink,theme] of stores){
    const u=l+step*(first+n*.5)
    for(let i=first;i<first+n;i++){
      const x=l+step*(i+.5)
      storefront(ctx,x,1.068,step-.139,i,i===first+1,theme)
    }
    const w=step*n-.828
    // Painted fascia with the name set into the centre section.
    b.box(u,3.456,1.87,w+.064,.71,.242,iron)
    art.label(name,u,3.462,2.011,w-.04,.664,base,ink,
      theme==='ice'||theme==='flowers'?'bold italic 52px Georgia':'bold 39px Arial')
    if(theme==='ice'||theme==='flowers'){
      const d=theme==='ice'?0x9d2933:0x295339
      b.quad([u-w/2,3.011,1.863],[u+w/2,3.011,1.863],[u+w/2,2.686,2.766],[u-w/2,2.686,2.766],d)
      b.box(u,2.611,2.771,w,.162,.055,d)
      for(const s of [-1,1])b.bar([u+s*w*.483,2.27,1.82],[u+s*w*.483,2.715,2.717],.021,iron,S.steel,4)
    }
  }
  for(const [height,thick,width,tone] of [[5.721,.283,.72,limestone],[5.91,.158,.916,trim],
    [14.44,.34,.556,putty],[14.686,.131,.675,trim],[17.676,.174,.72,limestone],[20.113,.23,.752,trim]]){
    b.box(mid,height,1.146,r-l+.374,thick,width,tone)
  }
  for(let i=0;i<bays;i++){
    const u=l+(i+.5)*step
    for(let floor=0;floor<3;floor++){
      const y=[8.087,12.207,16.199][floor],h=floor===2?1.874:2.706
      sash(ctx,u,y,1.186,floor===2?1.82:1.591,h,i*7+floor,floor===0)
    }
    if(i===0||i===2||i===8||i===11){
      b.box(u-1.433,10.26,1.248,.302,8.34,.234,limestone)
      b.box(u-1.433,14.311,1.286,.516,.153,.332,trim)
    }
    // Shallow grey mansard laid over the measured upper wall.
    const bottom=(x)=>[x,17.737,1.533],top=(x)=>[x,20.282,.93]
    const a=u-step*.5,e=u+step*.5
    detail.stamp('roof',bottom(a),bottom(e),top(e),top(a),0x6a6d74)
    if(i%3!==1)dormer(ctx,u,1.622,18.001,i+2,1.42,1.607,1.358)
  }
  b.box(mid,20.273,1.028,r-l+.26,.182,.306,iron)
  const slate=0x5c6065
  const a=[l-.153,20.293,.996],e=[r+.036,20.293,.916],g=[-81.68,23.893,-8.32],h=[l-.183,23.87,-8.35]
  b.quad(a,e,g,h,slate)
  b.fan([e,[-73.66,20.33,-31.23],g],slate)
  b.box(-72.815,5.408,.67,3.487,.423,1.256,limestone)
  colonnade(ctx,r,-71.14,1,1.688,5.48,false)
  storefront(ctx,-72.84,.916,3.131,2,false,'flowers')
  ironwork(art,-72.786,5.923,1.319,3.495,.603)
  for(const u of [-74.454,-71.148])urn(b,u,5.661,1.271,.841)
  local(ctx,r,0,-Math.PI/2,()=>{
    b.box(14.979,12.842,.577,32.01,14.668,.341,plasterOchre)
    for(let i=0;i<9;i++){
      const u=.826+i*3.48
      for(const y of [8.14,12.24,16.192])
        sash(ctx,u,y,.76,1.582,y>15?1.874:2.664,i*4+Math.floor(y),false)
      if(i<2)continue
      storefront(ctx,u,.539,3.32,i,i===4,'closed')
      b.box(u-1.74,2.728,.841,.476,5.581,.477,limestone)
    }
    for(const y of [5.84,14.494,17.693,20.188])b.box(14.977,y,.822,32.04,.238,.477,trim)
    storefront(ctx,1.384,3.763,4.676,2,true,'flowers')
    colonnade(ctx,-.84,3.611,1,4.157,5.484,false)
  })
  for(let j=0;j<7;j++){
    const u=-80.43+j*.9
    b.bar([u,-.011,2.127],[u,.39,2.127],.167,0x765040,S.matte,6,.232)
    plant(ctx,u,.36,2.127,.642)
    art.panel('geraniums',u,.917,2.261,.705,.326)
  }
}

export function buildFronts(ctx){
  townHotel(ctx)
  easternWing(ctx)
  shops(ctx)
}

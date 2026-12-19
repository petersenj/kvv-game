import { S,canvas,decal,tint } from '../../rendering/geometry.js'
import { screen,pairedDoor,visor,stationMark } from './depot-buildings-details.js'
import { arch,cornice,pediment } from './depot-buildings-historic.js'

// Local coordinates are taken on the surveyed wall, left to right from
// outside. Openings without a mapped OSM entrance are estimated from
// exterior views. Keep profiles with the building, not the station ID:
// several stations have adjacent offices from a different period.
const white=0xeeeae0,iron=0x393e3d
const bays=(w,n,margin=0)=>Array.from({length:n},(_,i)=>margin+(i+.5)*(w-2*margin)/n)

// Keep measured doors, even if a facade is split across several LoD2
// planes. Fit the window rhythm to them, avoiding a coincident window.
function row(xs,doors,fn,space=1.86){
  for(const [j,x] of xs.entries())if(!doors.some(d=>Math.abs(d-x)<space))fn(x,false,j)
  for(const x of doors)fn(x,true,0)
}

function courses(f,height,stone,stripe=false){
  const {rect,ledge,width:w}=f
  rect(w/2,height/2,w,height,.011,stone,S.concrete)
  for(let y=.56,j=0;y<height-.18;y+=.343,j++){
    if(stripe && j%2===0)rect(w/2,y-.174,w,.332,.016,0xe6caba,S.concrete)
    rect(w/2,y,w,.018,.019,tint(stone,.76))
  }
  rect(w/2,.21,w,.42,.022,tint(stone,.75),S.concrete)
  ledge(w/2,height,w,.129,.19,stone)
  ledge(w/2,height+.153,w,.089,.242,tint(stone,1.08))
}

function cornerBlocks(f,c){
  const {width:w,height:h,rect}=f
  for(const x of [.231,w-.231]){
    rect(x,h/2,.417,h-.03,.025,c,S.concrete)
    for(let j=0,y=.51;y<h-.44;j++,y+=.46){
      rect(x,y,.44,.416,.027,tint(c,j%2===0?1.09:1.04),S.concrete)
    }
  }
}

function windowBox(f,s,x,b,t,w,count,lit=false,frame=s.frame){
  const {ledge,rect}=f,y=(b+t)/2
  rect(x,y,w+.31,t-b+.219,.036,s.stone,S.concrete)
  screen(f,x,b,t,w,count*2,[t-.51],frame,lit,.061)
  for(let j=1;j<count;j++)ledge(x+(j/count-.5)*w,y,.157,t-b,.114,s.stone)
  ledge(x,b-.068,w+.376,.137,.183,s.stone)
  ledge(x,t+.071,w+.361,.129,.149,s.stone)
}

function portal(f,s,x,top,w,door,lit=false,rise=w/2){
  const {rect,ledge}=f
  w=Math.min(w,2*Math.min(x,f.width-x)-.031)
  const b=door?.111:1.055
  rect(x,(b+top)/2,w+.288,top-b,.037,s.stone,S.concrete)
  if(door)pairedDoor(f,x,w,top,s.frame,.075)
  else{
    screen(f,x,b,top,w,2,[top-.835],s.frame,lit,.074)
    ledge(x,b-.068,w+.369,.13,.189,s.stone)
  }
  arch(f,x,top,w/2,rise,s.stone,0x263336,(lit||door)?S.light:S.window,.157,.15)
  rect(x,top+rise*.47,.055,rise*.949,.108,s.frame)
  for(const side of [-1,1]){
    const u=x+side*(w/2+.074)
    rect(u,(top+b)/2,.144,top-b,.149,s.stone,S.concrete)
    ledge(u,top,.252,.109,.183,tint(s.stone,1.06))
  }
}

function lettering(root,f,text,x,y,w,h,stone){
  f.ledge(x,y,w+.05,h+.053,.144,stone)
  if(typeof document==='undefined')return
  const tex=canvas(560,70,(g,W,H)=>{
    g.fillStyle='#eee6d4'
    g.fillRect(0,0,W,H)
    g.font='600 55px Georgia'
    g.fillStyle='#312b26'
    g.textAlign='center'
    g.fillText([...text].join(' '),W/2,53,W-29)
  })
  decal(root,tex,f.at(x,y,.15),w,h,f.yaw,0,false)
}

// Bad Wildbad, the Enztal terminus. After the recent restoration the
// upper wings are ochre. The alternating sandstone courses and central
// clock remain. The platform roof is built by regional-platforms.js.
// www.bauforschung-bw.de/objekt/id/188509290715/bahnhof-in-75323-bad-wildbad/
function wildbad(root,f,i,s,signage,name){
  const {ledge,at,batch,width:w,height:h}=f,x=w/2,c=s.stone
  courses(f,4.76,c,true)
  cornice(f,h-.156,s.frame,w>3)
  if(w<1.6)return
  const main=i===6||i===7,wing=h>11
  const xs=main?bays(w,11,.2):bays(w,Math.max(1,Math.round(w/3.5)),.33)
  for(const [j,u] of xs.entries()){
    const door=main?Math.abs(u-x)<3.58:i===16&&j===0
    portal(f,s,u,3.291,main?1.936:1.822,door,(j+i)%7===0)
    if(h<7)continue
    const middle=wing&&w>9&&j===1
    const span=middle?2.515:1.359
    windowBox(f,s,u,5.51,7.553,span,middle?2:1,i===10&&j===0)
    ledge(u,7.812,span+.52,.163,.247,s.frame)
    if(middle){
      ledge(u,5.437,span+.772,.184,.337,s.frame)
      for(const side of [-1,1]){
        const q=u+side*(span/2+.189)
        batch.bar(at(q,5.5,.219),at(q,7.773,.219),.097,s.frame,S.matte,6)
        ledge(q,7.574,.294,.237,.325,s.frame)
      }
    }
    if(wing)windowBox(f,s,u,9.52,11.081,span,middle?2:1,false,white)
  }
  if(wing)ledge(x,8.528,w,.164,.219,c)
  if(i===7)signage(root,f,s,name,x,4.71)
  if(i!==6)return
  // The cast-iron portico is on the town side, across from the tracks.
  pediment(f,x,8.445,2.38,1.368,s.frame)
  batch.clock(at,x,8.682,1.183,.482,1)
  const depth=3.884
  visor(f,x,4.719,w,depth,iron)
  for(let j=0;j<=8;j++){
    const u=.29+(w-.58)*j/8,z=depth-.227
    batch.bar(at(u,.226,z),at(u,4.666,z),.075,iron,S.steel,7)
    batch.bar(at(u,0,z),at(u,.478,z),.146,iron,S.steel,7)
    batch.bar(at(u,4.611,z),at(u,4.611,.134),.091,iron,S.steel,4)
    for(const side of [-1,1]){
      if((j===0&&side<0)||(j===8&&side>0))continue
      batch.bar(at(u,3.787,z),at(u+side*.977,4.608,z),.044,iron,S.steel,4)
    }
  }
}

// Eppingen has two square pavilions with white upper storeys and
// three entrance arches at the middle of the low connecting tract.
// eppingen-tourismus.de/restaurant/bistro-am-gleis-1/
function eppingen(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge}=f
  const wing=h>9,x=w/2
  courses(f,wing?5.01:h-.31,s.stone)
  cornice(f,h-.1,s.stone,false)
  if(w<1.7)return
  cornerBlocks(f,s.stone)
  const xs=wing&&w>11?bays(w,3,1.073):bays(w,Math.max(1,Math.round(w/3.19)),.512)
  row(xs,doors,(u,door,j)=>portal(f,s,u,3.331,door?1.661:1.358,door,(j+i)%9===0))
  if(wing){
    ledge(x,6.113,w,.095,.105,s.stone)
    for(const u of xs){
      const pair=w>11&&Math.abs(u-x)<.25
      windowBox(f,s,u,6.156,8.229,pair?2.123:1.225,pair?2:1)
      ledge(u,8.493,pair?2.69:1.809,.128,.213,s.stone)
    }
  }
  if(i===17)signage(root,f,s,name,x,4.651)
}

// The five-bay central arcade at Neckarsulm and the six-bay one at
// Öhringen have different rhythms and very different end pavilions.
function neckar(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge,at,batch}=f,x=w/2
  const oe=s.key==='w191000550',central=oe?i===2||i===3:i===2||i===21
  const c=s.stone
  cornice(f,h-.141,c)
  ledge(x,5.163,w,.118,.165,c)
  ledge(x,8.317,w,.112,.12,c)
  if(w<2.2)return
  const end=(u,pair)=>{
    const width=pair?2.32:1.302
    windowBox(f,s,u,5.72,7.742,width,pair?2:1)
    windowBox(f,s,u,8.666,h-1.024,width,pair?2:1,false,white)
  }
  if(central){
    const pitch=oe?2.706:2.842,count=oe?6:5
    const xs=bays(w,count,(w-pitch*count)/2)
    if(!oe&&doors.length===2){
      // The portal is offset along the wall. Keep its two door centres
      // and the blind bay between them separate from the upstairs rhythm.
      const [a,b]=doors.slice().sort((a,b)=>a-b)
      xs.splice(0,5,2.079,5.558,a,(a+b)/2,b)
    }else if(doors.length)xs[2]=doors[0]
    for(const [j,q] of xs.entries()){
      // Recessed central loggia. Pilaster bases and capitals project
      // forward of the semicircular arches.
      portal(f,s,q,3.113,pitch-.479,true)
      end(x+(j-(count-1)/2)*pitch,false)
    }
    for(let j=0;j<=count;j++){
      const u=j===0?xs[0]-pitch/2:j===count?Math.min(w-.184,xs[j-1]+pitch/2):(xs[j-1]+xs[j])/2
      ledge(u,1.669,.308,3.221,.197,c)
      ledge(u,.378,.451,.604,.286,tint(c,.87))
      ledge(u,3.114,.503,.171,.245,tint(c,1.082))
    }
    if(oe&&i===3){
      for(const side of [-1,1]){
        const u=x+side*10.912
        end(u,true)
        for(const shift of [-.803,.803])portal(f,s,u+shift,3.265,1.077,false)
        end(x+side*15.46,false)
        portal(f,s,x+side*15.46,3.265,1.367,false)
      }
      batch.clock(at,x,4.745,.904,.379,1)
      stationMark(root,f,x,6.571,.966)
    }
    if(i===(oe?2:21))signage(root,f,s,name,x,4.841)
  }else{
    const xs=bays(w,Math.max(1,Math.round(w/3.17)),.239)
    row(xs,doors,(u,door,j)=>portal(f,s,u,3.23,1.553,door,j===1&&i===5))
    for(const u of xs)end(u,false)
    if(!oe&&i===11)lettering(root,f,'NECKARSULM',x,4.712,3.811,.433,c)
  }
}

function kraichgau(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge,at,batch}=f,x=w/2,c=s.stone
  const sinsheim=s.key==='w1110681813'
  if(w<2){
    if(sinsheim)f.rect(x,h/2,w,h,.008,c,S.concrete)
    return
  }
  const band=sinsheim?4.662:4.91
  if(!sinsheim)courses(f,Math.min(h-.347,band),c)
  else{
    f.rect(x,.305,w,.61,.012,0x956351,S.concrete)
    ledge(x,band,w,.238,.183,c)
    ledge(x,band+.162,w,.078,.289,tint(c,1.109))
  }
  cornice(f,h-.154,c,false)
  cornerBlocks(f,c)
  const long=sinsheim?i===2:i===12
  const end=sinsheim?i===10||i===28:i===3||i===5
  let xs=bays(w,Math.max(1,Math.round(w/3.67)),.393)
  if(end)xs=bays(w,sinsheim?2:3,.684)
  const side=sinsheim&&end
  const wing=!sinsheim&&w>7&&w<9
  if(wing)xs=[x]
  if(long&&sinsheim)xs=bays(w,6,.533)
  row(xs,doors,(u,door,j)=>{
    if(side&&!door)windowBox(f,s,u,1.021,3.272,1.841,2,i===10)
    else portal(f,s,u,3.104,long&&sinsheim?2.349:1.524,door,(i+j)%6===1)
  },side?2.53:2.09)
  if(h>7){
    for(const [j,u] of xs.entries()){
      const pair=side||wing||(end&&!sinsheim&&j===1)
      const span=pair?2.268:1.223
      windowBox(f,s,u,band+.547,band+2.724,span,pair?2:1,false,white)
      if(!sinsheim){
        windowBox(f,s,u,8.982,h-1.153,span,pair?2:1,i===3&&j===0,white)
        const jamb=0x6a4839
        ledge(u,band+.401,span+.519,.116,.271,jamb)
        ledge(u,8.837,span+.519,.116,.259,jamb)
      }
    }
  }
  if(sinsheim&&long){
    // Thin metal balustrade above the station forecourt arcade.
    ledge(x,band-.054,w,.174,.746,c)
    for(const height of [.127,.937])ledge(x,band+height,w,.058,.724,iron,S.steel,.681)
    const n=Math.round(w/.207)
    for(let j=0;j<=n;j++){
      const u=w*j/n
      batch.bar(at(u,band+.013,.71),at(u,band+.907,.71),j%9===0?.025:.014,iron,S.steel,4)
    }
  }
  if(side)lettering(root,f,'SINSHEIM',x,8.042,4.298,.469,c)
  if(i===(sinsheim?8:11))signage(root,f,s,name,x,4.088)
}

// Freudenstadt Stadt. The centre of the station entrance sits on a bay
// of the glazed link, below a dense transom grille. Keep the end annex
// and platform opening on their own surveyed planes.
function stadt(root,f,i,s,doors,signage,name){
  const {width:w,height:h,rect,ledge}=f
  if(w<2)return
  const x=w/2,street=i===7,rail=i===8
  const n=street?11:Math.round(w/3.686),step=(w-.41)/n
  const us=bays(w,n,.205)
  const c=0xbb8b78,frame=s.frame,top=h-.372
  rect(x,top/2,w,top,.013,0x463b32)
  for(const [j,u] of us.entries()){
    const door=doors.find(d=>Math.abs(d-u)<step*.5)
    const main=street&&Math.abs(u-doors[0])<step*1.6
    const b=(door||main)?.121:.612
    screen(f,u,b,top,step-.283,main?6:5,[1.26,2.782,3.19],iron,main||j%3===1)
    if(main||door)pairedDoor(f,door??u,Math.min(2.851,step-.493),2.911,frame,.112)
    if(street||rail){
      const a=step-.268
      for(let j=0;j<=14;j++)rect(u+(j/14-.5)*a,top-.484,.039,.924,.104,iron)
      rect(u,top-.943,a,.106,.114,iron)
    }
  }
  for(let k=0;k<=n;k++){
    const u=.205+k*step
    ledge(u,top/2,.367,top,.189,c)
    for(let y=.44;y<top;y+=.411)rect(u,y,.369,.018,.193,tint(c,.73))
    if(street&&Math.abs(u-doors[0])<7.11){
      ledge(u,2.894,.187,.938,.352,iron,S.steel,.185)
      // Emissive narrow strips rather than another glazed room.
      for(let j=0;j<6;j++)rect(u,2.532+j*.144,.145,.145,.354,0xffe6b9,S.light)
    }
  }
  ledge(x,h-.313,w,.176,.344,0x423e37,S.steel)
  if(street)stationMark(root,f,doors[0],3.641,1.409,.34)
  if(rail)signage(root,f,s,name,x,3.627)
}

function freudenstadt(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge}=f,x=w/2
  const central=i===20||i===22,low=i>=27&&i<=32
  if(!central&&!low)return false
  const c=s.stone,red=0x763e31
  f.rect(x,.354,w,.709,.014,tint(c,.737),S.concrete)
  const xs=bays(w,central?3:Math.round(w/3.42),.763)
  row(xs,doors,(u,door,j)=>{
    if(door){
      pairedDoor(f,u,2.056,3.295,red)
      visor(f,u,3.451,2.954,.962,iron)
    }else if(i<=29)portal(f,s,u,3.079,1.677,false,false,.461)
    else windowBox(f,s,u,.838,3.412,1.807,2,j%3===0,red)
  })
  ledge(x,4.213,w,.135,.137,c)
  if(central){
    for(const [j,u] of xs.entries()){
      windowBox(f,s,u,5.094,7.284,j===1?2.418:1.52,j===1?2:1,j===2,white)
      windowBox(f,s,u,8.698,10.577,1.7,2,false,white)
    }
    ledge(x,8.036,w,.127,.137,c)
  }
  if(i===30)signage(root,f,s,name,x,3.932)
  if(i===32)stationMark(root,f,doors[0],4.131,.942)
  return true
}

// Bad Friedrichshall, flat roof over a deep two-storey portico. Two
// collinear wall sections span the five office windows beside the entrance.
function friedrichshall(root,f,i,s,doors,signage,m,points,wallFrame){
  if(i===11)return true
  if(i===10)f=wallFrame(f.batch,points[m.facades[10][0]],points[m.facades[11][1]],f.height)
  const {width:w,height:h,ledge,rect,batch,at}=f
  if(w<2.1)return true
  const high=h>9,x=w/2,c=0xb9ac9b
  rect(x,h/2,w,h,.008,0xd2c7b6,S.concrete)
  rect(x,.515,w,1.03,.013,0x877466,S.concrete)
  ledge(x,h-.202,w+.077,.172,.631,0x72685d,S.steel)
  if(high){
    const portal=i===10
    const offset=portal?5.381:0
    const xs=bays(w-offset,portal?5:Math.max(1,Math.round(w/2.358)),.357)
    if(portal){
      rect(2.532,4.811,3.994,8.892,.015,0x49382f,S.concrete)
      for(const q of [.372,4.821]){
        ledge(q,4.925,.55,9.824,.486,0xc4b49f)
        ledge(q,.498,.55,.994,.493,0x846e5a)
      }
      batch.curtain(at,.577,4.583,.243,8.991,.033)
      for(const q of [1.579,2.589,3.571])rect(q,4.596,.084,8.795,.066,iron)
      pairedDoor(f,2.606,2.565,3.014,iron,.097,true)
      visor(f,2.565,3.591,4.212,.644,0x3c3935)
      stationMark(root,f,2.565,3.298,.693,.238)
      batch.clock(at,.537,4.633,1.041,.576,1)
    }
    for(const [j,z] of xs.entries()){
      for(const y of [1.373,6.087]){
        const q=offset+z,span=Math.min(1.531,(w-offset)/xs.length-.416)
        rect(q,y+1.101,span+.18,2.396,.028,tint(c,.718),S.concrete)
        screen(f,q,y,y+2.202,span,1,[],white,j%3===0&&y<5)
        ledge(q,y-.105,span+.25,.091,.156,0x695e52,S.steel)
      }
    }
    return true
  }
  const xs=bays(w,Math.max(1,Math.round(w/3.09)),.468)
  row(xs,doors,(u,door,j)=>{
    if(door)pairedDoor(f,u,2.179,3,iron)
    else screen(f,u,.817,3.176,2.04,3,[2.728],iron,j%5===1)
  })
  if(i===4)signage(root,f,s,m.name,x,3.539)
  return true
}

function lauffen(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge,rect}=f,x=w/2
  // The glass lift shaft is a separate 2.4 m projection present in the
  // building survey. This is not the lift already on the island platform.
  if(i>=15&&i<=17){
    const rails=[2.522,5.083,7.683,10.223]
    screen(f,x,.236,h-.101,w-.045,2,rails,0xced1ca)
    for(const y of rails)if(y<h)ledge(x,y,w,.128,.148,0xcdd1ca,S.steel)
    for(const u of [.097,w-.097])ledge(u,h/2,.132,h,.158,0xb6b8af,S.steel)
    if(i===16)pairedDoor(f,x,1.52,2.515,iron,.166,true)
    return true
  }
  const tower=i===18||i===19||i===24
  if(tower){
    rect(x,h-1.026,w,2.057,.012,0xbb8279,S.concrete)
    ledge(x,h-.124,w,.157,.532,0x555953,S.steel)
    const baysCount=i===24?3:1
    for(const u of bays(w,baysCount,.246)){
      const wide=baysCount===1?2.283:1.757
      screen(f,u,h-1.42,h-.68,wide,2,[],iron)
      for(const y of [4.364,7.528]){
        screen(f,u,y,y+2.025,wide,2,[y+.468],0x706f6b)
        ledge(u,y+2.094,wide+.123,.192,.197,0x555550,S.steel)
      }
    }
    screen(f,x,.228,3.178,w-.355,3,[2.63],iron,true)
    for(const door of doors)pairedDoor(f,door,1.289,2.628,white,.112,true)
    return true
  }
  if(i===27||i===28||i===29){
    screen(f,x,.162,3.252,w-.124,Math.round(w/1.122),[.442,2.59],iron,true)
    for(const door of doors)pairedDoor(f,door,1.973,2.765,white,.123,true)
    ledge(x,3.624,w,.753,.256,0xc3c4c0,S.paint)
    ledge(x,4.057,w,.151,.428,iron,S.steel)
    return true
  }
  if(i===21||i===26){
    const xs=bays(w,Math.round(w/3.914),.337)
    for(const [j,u] of xs.entries()){
      const span=w/xs.length-.524
      screen(f,u,.206,3.137,span,3,[2.542],iron,j%2===0)
      screen(f,u,4.521,6.707,span-.237,3,[4.96],iron)
      ledge(u,6.798,span,.228,.245,0x5c5350,S.steel)
      if(i===21)screen(f,u,7.424,9.13,span-.237,3,[],iron)
    }
    ledge(x,3.502,w,.276,.297,0xad706b)
    if(i===26)signage(root,f,s,name,x,3.951)
    return true
  }
  return false
}

function woerth(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge}=f
  if(w<2.1)return true
  const x=w/2,c=s.stone,wing=i===6||i===14
  cornerBlocks(f,c)
  cornice(f,h-.139,c)
  ledge(x,4.855,w,.169,.227,c)
  const xs=bays(w,i===19?4:Math.max(1,Math.round(w/2.967)),.498)
  row(xs,doors,(q,door,j)=>{
    if(door){
      pairedDoor(f,q,2.097,3.547,0x655a4e)
      visor(f,q,3.817,4.968,1.18,iron)
      if(i===19)stationMark(root,f,q,3.353,.653)
    }else windowBox(f,s,q,1.146,3.568,1.252,1,i===14||j===3,white)
  })
  if(wing){
    windowBox(f,s,x,6.089,8.719,3.622,3,false,white)
    pediment(f,x,9.087,1.625,.706,c)
  }else{
    for(const q of xs){
      windowBox(f,s,q,6.061,8.611,1.283,1,false,white)
      ledge(q,8.913,1.782,.144,.207,c)
    }
  }
  if(i===17)signage(root,f,s,name,x,4.282)
  return true
}

// Germersheim's preserved timber framing has close-set diagonal braces
// over ochre brick infill. Keep braces off the long central entrance.
function germersheim(f,i,s){
  const {at,batch,rect,ledge,width:w,height:h}=f
  if(w<1.78)return
  const stick=0x6b3b2b,red=0x965136
  const x=w/2,wing=i===9||i===11||i===14
  const floors=h>7||i===11?2:1,top=floors===2?8.177:h-.213
  const count=wing?3:Math.max(1,Math.round(w/3.221))
  const us=bays(w,count,.257),pitch=(w-.514)/count
  const frame=(u,b,t)=>{
    for(const v of [u-1.011,u+1.011])rect(v,(t+b)/2,.118,t-b,.115,stick)
    for(const v of [b,t])ledge(u,v,pitch,.121,.113,stick,S.matte)
  }
  for(let l=0;l<floors;l++){
    const b=l===0?.524:4.472,t=l===0?Math.min(top,4.024):top
    for(const [j,u] of us.entries()){
      if(!l&&(i===16||i===15)&&j===Math.floor(us.length/2)){
        screen(f,u,.107,3.25,2.164,2,[.87,2.512],stick)
        visor(f,u,3.554,3.123,.915,iron)
      }else{
        windowBox(f,s,u,b+.379,t-.284,Math.min(pitch-.628,1.449),1,j===0&&i===14)
      }
      if(pitch>2.368)frame(u,b,t)
      if(j===us.length-1||pitch<2.822)continue
      const q=us[j+1]
      for(const side of [-1,1]){
        const v=side===1?b:t
        batch.bar(at(u+1.032,v,.094),at(q-1.032,side===1?t:b,.094),.076,red,S.matte,4)
      }
    }
  }
  if(floors>1)cornice(f,4.423,red)
  rect(x,.299,w,.568,.027,0x916254,S.concrete)
  if(wing){
    // Both gables have dark vertical boarding over the upper storey.
    const r=w/2,max=12.02,base=9.835
    rect(x,(base+top)/2,w,base-top,.039,0x594841)
    batch.fan([at(0,base,.043),at(w,base,.043),at(x,max,.043)],0x594841)
    cornice(f,top+.138,stick)
    for(let u=.217;u<w;u+=.196){
      const t=base+(max-base)*(1-Math.abs(x-u)/r)
      rect(u,(top+t)/2,.019,t-top,.049,0x322c27)
    }
    for(const side of [-1,1])screen(f,x+side*.366,9.186,10.928,.593,1,[],0x9d8e7c)
  }
}

// Eutingen im Gäu. The long, recessed dormer follows the steep hipped
// roof. The base is sandstone and the upper facade has dark cladding.
// stellwerke.info/stw/stw.php?id=3688
function eutingen(root,f,i,s,doors,signage,name){
  const {width:w,height:h,at,ledge,rect,batch}=f,x=w/2,long=w>20
  const base=3.271,c=s.stone,top=h+2.626
  batch.surface([at(0,.01,.012),at(w,.01,.012),at(w,base,.012),at(0,base,.012)],c,2)
  ledge(x,base,w,.141,.196,0x443c3a)
  for(let u=.259;u<w;u+=.204)rect(u,(base+h)/2,.019,h-base,.034,0x312f30)
  const count=long?11:3
  for(const [j,u] of bays(w,count,.685).entries()){
    const lit=i===2&&j%3===0
    for(const y of [4.526,7.743]){
      screen(f,u,y,y+1.414,1.96,2,[],white,lit)
      ledge(u,y-.073,2.095,.148,.123,0xd1cdc6,S.steel)
      if((j+Math.round(y))%4===0)rect(u,y+.961,1.873,.782,.109,0xcac7c3,S.steel)
    }
  }
  if(long){
    const u=doors[0]??17.411
    for(const [a,b] of [[1.82,u-1.855],[u+1.855,w-1.82]]){
      screen(f,(a+b)/2,1.164,2.961,b-a,Math.round((b-a)/1.156),[],white)
      ledge((a+b)/2,1.077,b-a+.184,.179,.137,0xbbb2a4)
    }
    rect(u,1.517,2.093,2.851,.036,0x332d29)
    pairedDoor(f,u,1.815,2.773,iron,.108,true)
    visor(f,u,3.349,4.421,1.651,0x51483e)
    if(i===0)signage(root,f,s,name,u,3.932)
    const a=5.381,b=w-a,y=h+.755,d=-.784
    rect(x,(y+top)/2,b-a,top-y,d,0x564f4b)
    for(const p of [a,b]){
      batch.fan([at(p,y,d),at(p,top,d),at(p,top,-3.22)],0x554f4c)
    }
    ledge(x,top,b-a+.177,.171,d+.144,s.gutter,S.steel,-3.21)
    for(const t of bays(b-a,9))screen(f,a+t,y+.074,top-.24,2.105,2,[],white,false,d+.037)
  }else{
    for(const u of bays(w,3,.761))screen(f,u,1.014,2.778,1.276,2,[],white)
    const z=-1.074
    ledge(x,h+1.791,3.81,1.533,z,s.wall,S.steel,-3.155)
    screen(f,x,h+1.187,h+2.343,2.763,2,[],white,false,z+.031)
  }
}

// The red brick upper storeys of Schwaigern differ from the sandstone
// fronts at Kochendorf and Weinsberg. All retain paired central lights.
function hohenlohe(root,f,i,s,signage,m){
  const {width:w,height:h,at,ledge,rect,batch}=f
  const x=w/2,c=s.stone,brick=s.key==='w92430796',weinsberg=s.key==='w88280572'
  const kochendorf=s.key==='w37132490',oculus=weinsberg&&w>3&&w<4.2
  if(w<1.6)return
  const end=w<7,centre=brick?i===2||i===16:weinsberg?i===21||i===2:false
  const xs=bays(w,centre?(brick?3:1):end?1:3,.239)
  if(brick)courses(f,4.658,c)
  else ledge(x,4.611,w,.166,.183,c)
  if(h>7){
    cornice(f,h-.099,c,false)
    ledge(x,7.931,w,.11,.14,c)
  }
  for(const [j,u] of xs.entries()){
    const pair=end&&w>4.063,lit=!m.former&&!kochendorf&&j===0&&i%3===0
    const door=centre&&(j===1||!brick)
    if((weinsberg&&pair&&!door)||(kochendorf&&i===1)){
      for(const side of [-1,1])portal(f,s,u+side*.702,3.181,1.079,false)
    }else{
      portal(f,s,u,3.137,door?1.732:1.393,door,lit)
    }
    if(h>7){
      if(!oculus)windowBox(f,s,u,5.193,7.253,pair?2.287:1.231,pair?2:1,lit)
      if(kochendorf){
        screen(f,u,8.194,9.027,pair?2.151:1.175,2,[],white)
      }else windowBox(f,s,u,8.314,h-.782,pair?2.151:1.175,pair?2:1)
    }
  }
  if(weinsberg){
    if(i===12||i===17)lettering(root,f,'WEINSBERG',x,4.176,w-.29,.401,c)
    if(oculus){
      batch.bar(at(x,6.148,.13),at(x,6.148,.183),.302,c,S.concrete,12)
      batch.bar(at(x,6.148,.185),at(x,6.148,.197),.175,0x322d27,S.matte,12)
    }
  }
  if(kochendorf&&i===1){
    // The historic platform roof spans the set-back middle section.
    // Its back and front offsets here are relative to the projecting wing.
    ledge(-8.447,4.117,16.908,.167,.775,0x64645b,S.steel,-3.228)
    for(let j=0;j<5;j++){
      const u=-.431-j*4.017
      batch.bar(at(u,.103,.524),at(u,4.076,.524),.071,0x645d48,S.steel,6)
      batch.bar(at(u,4.056,-2.81),at(u,4.056,.682),.078,iron,S.steel,4)
    }
    lettering(root,f,'KOCHENDORF',x,4.284,3.717,.374,c)
  }
  if(brick){
    for(const side of [-1,1])ledge(x+side*(x-.142),7.601,.164,5.613,.131,c)
    if(i===16){
      visor(f,x,4.706,w,2.384,0x645d4c)
      for(const u of [.55,4.11,7.925,w-.55]){
        batch.bar(at(u,3.74,.139),at(u,4.623,1.561),.046,iron,S.steel,5)
        batch.bar(at(u,4.612,.083),at(u,4.612,2.13),.07,iron,S.steel,5)
      }
    }
  }
  if(i===m.front&&!m.former&&!kochendorf){
    const y=brick?4.306:4.352
    signage(root,f,s,m.name,x,y)
  }
}

function baden(root,f,i,s,doors,signage,m){
  const {width:w,height:h,ledge,rect}=f,x=w/2,c=s.stone
  const buehl=s.key==='w39166641',tower=!buehl&&i===11
  if(h<2.9||w<2)return
  cornice(f,h-.171,c,buehl)
  const count=tower?1:Math.max(1,Math.round(w/(buehl?3.251:3.379)))
  const xs=bays(w,count,.31)
  const levels=h>7?2:1
  const sill=buehl?1.138:1.354
  row(xs,doors,(u,door,j)=>{
    if(door||(!buehl&&i===4&&j===2)){
      pairedDoor(f,u,1.927,3.261,iron)
      return
    }
    if(buehl)windowBox(f,s,u,sill,3.544,1.299,1,j===1,white)
    else portal(f,s,u,3.375,1.604,false,i===8&&j===1,.321)
  })
  if(levels===2){
    const top=Math.min(h-1.182,7.451)
    for(const u of xs){
      windowBox(f,s,u,4.889,top,tower?2.276:1.229,tower?2:1,false,white)
      if(tower)windowBox(f,s,u,9.52,10.936,1.901,2)
    }
    if(buehl)ledge(x,4.206,w,.107,.194,c)
  }
  if(buehl){
    cornerBlocks(f,c)
    if(i===4)visor(f,x,4.318,w-.033,2.824,0x6a6259)
    if(i===12)for(const u of bays(w,3,.197))rect(u,8.108,1.053,.837,.056,0x49453f)
  }else{
    rect(x,.749,w,1.489,.021,0x9d6c53,S.concrete)
    for(let y=.136;y<1.418;y+=.213)rect(x,y,w,.018,.024,0x774c36)
    if(h>7)ledge(x,4.291,w,.167,.208,c)
  }
  if(i===m.front)signage(root,f,s,m.name,x,buehl?3.886:4.395)
}

export function regionalFront(root,f,i,doors,signage,s,m,points,wallFrame){
  switch(s.key){
    case 'w32887874':wildbad(root,f,i,s,signage,m.name);break
    case 'w88956305':eppingen(root,f,i,s,doors,signage,m.name);break
    case 'w191000550':
    case 'w45355781':neckar(root,f,i,s,doors,signage,m.name);break
    case 'w1110681813':
    case 'w142429379':kraichgau(root,f,i,s,doors,signage,m.name);break
    case 'w87421730':stadt(root,f,i,s,doors,signage,m.name);break
    case 'w208757644':return freudenstadt(root,f,i,s,doors,signage,m.name)
    case 'w48442435':return friedrichshall(root,f,i,s,doors,signage,m,points,wallFrame)
    case 'w104128315':return lauffen(root,f,i,s,doors,signage,m.name)
    case 'w52033217':return woerth(root,f,i,s,doors,signage,m.name)
    case 'w180708768':germersheim(f,i,s);break
    case 'w37516141':eutingen(root,f,i,s,doors,signage,m.name);break
    case 'w37132490':
    case 'w92430796':
    case 'w88280572':hohenlohe(root,f,i,s,signage,m);break
    case 'w39166641':
    case 'w172283024':baden(root,f,i,s,doors,signage,m);break
    default:return false
  }
  return true
}

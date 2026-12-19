import { S,tint } from '../../rendering/geometry.js'
import { screen,pairedDoor,stationMark } from './depot-buildings-details.js'

// Sandstone surrounds are modelled on the photographed fronts at Oos and
// Rastatt. Roof planes, wall lengths and door points stay in the LoD2 frame.
// The cornices, fluting, carved details and opening widths are estimates.
const gold=0xc1963f,cream=0xf3efe3

export function arch(f,x,base,r,rise,stone,fill,mat=S.concrete,trim=.167,d=.148){
  const {at,batch}=f
  const p=(j,w,z)=>at(x+(r+w)*Math.cos(j*Math.PI/10),base+(rise+w)*Math.sin(j*Math.PI/10),z)
  for(let j=0;j<10;j++){
    batch.fan([at(x,base,d-.076),p(j,0,d-.076),p(j+1,0,d-.076)],fill,mat)
    batch.quad(p(j,0,d),p(j,trim,d),p(j+1,trim,d),p(j+1,0,d),tint(stone,j%3===0?1.06:.99),S.concrete)
    batch.quad(p(j,0,d),p(j+1,0,d),p(j+1,0,d-.08),p(j,0,d-.08),tint(stone,.62))
  }
}

export function pediment(f,x,base,r,rise,stone,d=.281){
  const {batch,at,ledge}=f
  batch.fan([at(x-r,base,d-.04),at(x+r,base,d-.04),at(x,base+rise,d-.04)],stone,S.concrete)
  const thickness=Math.min(.143,r*.07)
  ledge(x,base,2*r+.25,thickness*1.45,d+.031,tint(stone,1.08))
  for(const sign of [-1,1]){
    const L=at(x+sign*r,base,d),R=at(x,base+rise,d)
    batch.bar(L,R,thickness,tint(stone,1.23),S.concrete,4)
    batch.bar(at(x+sign*(r-.31),base,d),at(x,base+rise-.197,d),
      thickness*.5,tint(stone,.75),S.concrete,4)
  }
}

export function cornice(f,y,stone,dentils=true){
  const {width:w,ledge,rect}=f
  ledge(w/2,y-.174,w,.168,.27,stone)
  ledge(w/2,y-.061,w,.091,.318,tint(stone,1.16))
  rect(w/2,y-.355,w,.201,.026,tint(stone,.71),S.concrete)
  if(dentils){
    const count=Math.max(1,Math.round(w/.584))
    for(let i=0;i<count;i++)ledge((i+.5)*w/count,y-.342,.221,.183,.209,tint(stone,1.13))
  }
}

function pier(f,x,w,stone,high){
  const {ledge,rect,height:h}=f
  ledge(x,h*.5,w,h,.101,stone)
  for(let j=0;j<9;j++){
    const y=.468+j*.409
    rect(x,y,w,.024,.111,tint(stone,.634))
  }
  ledge(x,.36,w+.051,.55,.172,tint(stone,.81))
  ledge(x,1.049,w+.088,.137,.203,tint(stone,1.081))
  ledge(x,5.576,w+.123,.189,.221,tint(stone,1.064))
  if(high){
    const base=6.294,top=h-.683
    for(const k of [-1,0,1])rect(x+k*w*.226,(base+top)/2,.057,top-base,.129,tint(stone,.68))
    ledge(x,h-.537,w+.12,.193,.175,tint(stone,1.045))
    f.batch.bar(f.at(x,6.238,.131),f.at(x,6.238,.197),.171,tint(stone,.73),S.concrete,10)
    f.batch.bar(f.at(x,6.238,.193),f.at(x,6.238,.231),.115,tint(stone,1.18),S.concrete,6)
  }
}

function sash(f,x,b,t,w,c,pair,lit=false){
  const {ledge,rect}=f
  rect(x,(b+t)/2,w+.313,t-b+.24,.04,c,S.concrete)
  screen(f,x,b,t,w,2,[t-.724],cream,lit,.073)
  if(pair)ledge(x,(b+t)/2,.139,t-b,.123,c)
  else rect(x,(t+b)/2,.074,t-b,.107,cream)
  ledge(x,b-.083,w+.468,.119,.172,c)
  ledge(x,t+.078,w+.336,.119,.12,tint(c,.93))
  if(!pair)ledge(x,t+.204,w+.592,.095,.209,tint(c,1.08))
}

// The ground-floor segment arches in Oos are very shallow. In Rastatt
// the round arches over the three main portals have a solid tympanum.
function arcade(f,c,x,w,door,lit,rastatt=false){
  const {ledge,rect,batch,at}=f
  const sill=door?.153:1.168,top=rastatt?3.445:4.333
  const rise=rastatt?w*.48:.264
  rect(x,(sill+top)/2,w+.302,top-sill,.032,c,S.concrete)
  if(door){
    pairedDoor(f,x,w,top,cream,.077)
    rect(x,top-.973,w,.12,.143,cream)
  }else{
    screen(f,x,sill,top,w,3,[top-.886],cream,lit,.077)
    ledge(x,sill-.067,w+.459,.142,.186,c)
  }
  arch(f,x,top,w*.5,rise,c,0x263336,lit?S.light:S.window)
  for(const side of [-1,1]){
    const u=x+side*(w*.5+.083)
    rect(u,(sill+top)/2,.166,top-sill,.146,c,S.concrete)
    const v=x+side*w/6
    rect(v,top+.443*rise,.056,.893*rise,.104,cream)
  }
  const apex=top+rise
  batch.quad(at(x-.112,apex-.026,.199),at(x+.112,apex-.026,.199),
    at(x+.201,apex+.483,.199),at(x-.201,apex+.483,.199),tint(c,1.164),S.concrete)
  ledge(x,apex+.442,.424,.083,.237,c)
}

// Bahnsteig side and forecourt photos:
// commons.wikimedia.org/wiki/File:Bahnhof_(Gleisseite)_Baden-Baden_(2022).jpg
// and www.bahnhof.de/baden-baden/zukunftsbahnhof
function oosEntrance(root,f,s){
  const {height:h,width:w,rect,at,batch,ledge}=f
  const c=s.stone,x=w*.5
  rect(x,4.24,w,8.35,.024,c,S.concrete)
  for(const side of [-1,1])pier(f,x+side*2.319,.769,c,true)
  const width=3.278
  screen(f,x,.201,4.631,width,4,[3.385],cream,true,.079)
  pairedDoor(f,x,2.528,3.376,cream,.147,true)
  arch(f,x,4.631,width/2,.317,c,0x344247,S.window,.111,.201)
  ledge(x,3.43,width,.162,.241,cream)
  stationMark(root,f,x,4.113,.707,.236)
  for(const side of [-1,1]){
    ledge(x+side*1.763,2.393,.152,4.61,.251,tint(c,.83))
    ledge(x+side*1.861,2.393,.052,4.61,.267,tint(c,1.11))
  }
  ledge(x,5.529,w,.218,.323,c)
  ledge(x,5.672,w,.069,.407,tint(c,1.15))
  ledge(x,6.303,3.794,.073,.164,tint(c,1.07))
  ledge(x,7.596,3.742,.074,.164,tint(c,1.07))
  for(const sign of [-1,1])ledge(x+sign*1.806,6.928,.058,1.273,.163,tint(c,1.124))
  batch.bar(at(x,6.974,.131),at(x,6.974,.263),.737,tint(c,.76),S.concrete,28)
  batch.bar(at(x,6.974,.26),at(x,6.974,.312),.681,tint(c,1.14),S.concrete,28)
  batch.clock(at,x,6.974,1.149,.32,1)
  // Simplified shield below the clock.
  const shield=(u,y)=>at(x+u,6.081+y,.394)
  batch.fan([shield(-.228,.221),shield(.228,.221),shield(.202,-.081),shield(0,-.309),shield(-.202,-.081)],gold,S.paint)
  batch.quad(at(x-.21,6.283,.404),at(x-.023,6.288,.404),at(x+.198,5.951,.404),at(x+.092,5.876,.404),0xac3729,S.paint)
  cornice(f,h-.088,c)
  pediment(f,x,h-.115,2.777,1.824,c,.423)
  for(const [u,y,r] of [[x,h+1.689,.25],[.319,h-.048,.167],[w-.319,h-.048,.167]]){
    ledge(u,y+.151,r*2.38,.18,.414,c,S.concrete,-.108)
    batch.bar(at(u,y+.222,.166),at(u,y+4.44*r,.166),r,tint(c,1.1),S.concrete,4,.028)
  }
}

function oos(root,f,i,s,doors,signage,name){
  const {width:w,height:h,ledge,rect}=f,c=s.stone
  if(i===44){oosEntrance(root,f,s);return}
  rect(w/2,.587,w,1.174,.015,tint(c,.815),S.concrete)
  ledge(w/2,1.103,w,.155,.112,c)
  if(w<.59)return
  cornice(f,h,c)
  if(h>7){
    ledge(w/2,5.526,w,.159,.248,c)
    ledge(w/2,5.673,w,.078,.297,tint(c,1.13))
  }
  if(w<1.6){
    if(h>7)pier(f,w/2,w-.044,c,true)
    return
  }
  if(i===45||i===50){
    arcade(f,c,w/2,2.033,false,true)
    ledge(w/2,6.937,2.45,1.181,.125,c)
    screen(f,w/2,6.632,7.272,1.939,1,[],0xe2d6c3,false,.145)
    ledge(w/2,7.571,2.53,.084,.257,c)
    return
  }
  if(h<5.4){
    for(const x of doors)pairedDoor(f,x,1.627,2.65)
    return
  }
  const count=h>8?Math.max(1,Math.round(w/3.369)):Math.max(1,Math.round(w/3.476))
  const pitch=w/count
  for(let j=0;j<count;j++){
    const x=(j+.5)*pitch
    if(h>8)sash(f,x,6.516,8.914,1.204,c,false,(j+2*i)%7===0)
    if(doors.every(u=>Math.abs(u-x)>1.993))arcade(f,c,x,Math.min(pitch*.594,1.781),false,(i*11+j)%4===1)
  }
  for(const x of doors){
    const margin=Math.min(w-x,x,...doors.filter(u=>u!==x).map(u=>.5*Math.abs(x-u)))
    arcade(f,c,x,Math.min(1.857,margin*1.68),true,true)
  }
  if(i===39)signage(root,f,s,name,w/2,3.231)
  if(w>12)f.batch.bar(f.at(.13,.14,.167),f.at(.13,h-.187,.167),.066,s.gutter,S.steel,5)
}

function carvedLintel(f,x,y,c){
  const {ledge}=f
  ledge(x,y,2.402,.14,.212,c)
  for(const sign of [-1,1]){
    arch(f,x+sign*.423,y+.081,.418,.331,c,tint(c,.61),S.concrete,.103,.207)
    ledge(x+sign*.911,y-.192,.158,.232,.194,c)
  }
  ledge(x,y+.094,.139,.447,.253,tint(c,1.147))
}
// OSM n563665284 and w1064813697. The water already exists in the road
// tile. Keep a hole in the paving and add the stepped rim, a simplified
// bronze group and the fluted umbrella of the Rastatter Rätsel.
function umbrellaFountain(f){
  const {at,batch}=f
  const x=5.873,d=10.095,bronze=0x5c6457,patina=0x69786d
  const p=(u,y,v)=>at(x+u,y,d+v)
  const radial=(y,r,a)=>p(r*Math.sin(a),y,r*Math.cos(a))
  const ring=(y,r)=>Array.from({length:32},(_,i)=>radial(y,r,i*Math.PI/16))
  const border=ring(.075,2.104)
  const ground=ring(.011,1).map((_,i)=>{
    const a=i*Math.PI/16
    const r=1/Math.max(Math.abs(Math.sin(a))/10.8,Math.abs(Math.cos(a))/10.08)
    return radial(.011,r,a)
  })
  batch.loft([ring(.012,1.633),ring(.094,1.991),border],0xbabaa8,S.concrete)
  batch.loft([border,ground],0xbcb7a9,S.pavers)
  batch.bar(p(0,.01,0),p(0,.086,0),.445,0x67624e,S.concrete,4)
  batch.bar(p(0,.082,0),p(0,.478,0),.338,bronze,S.steel,4)
  for(const side of [-1,1]){
    const u=.149*side
    batch.bar(p(-u,.471,0),p(u,1.094,0),.164,patina,S.steel,7,.21)
    batch.bar(p(u,.984,0),p(u,1.777,0),.22,bronze,S.steel,7,.153)
    batch.sphere(...p(u,1.88,0),.154,.218,.173,patina,S.steel,6)
    batch.bar(p(u*1.72,1.766,.019),p(u*1.849,1.48,.204),.079,bronze,S.steel,5,.053)
    batch.bar(p(u*1.849,1.48,.204),p(-u,1.614,.252),.062,patina,S.steel,5,.036)
  }
  const lip=ring(1.988,.702)
  for(let i=0;i<32;i++)lip[i][1]+=.088*Math.sin(i*Math.PI/4)**2
  const cap=ring(2.64,.046),middle=ring(2.433,.524)
  batch.loft([lip,ring(2.204,.66),middle,cap],bronze,S.steel)
  for(let i=0;i<32;i+=4){
    batch.bar(middle[i],cap[i],.016,0x938668,S.steel,4)
    batch.bar(lip[i],middle[i],.014,patina,S.steel,4)
    batch.bar(lip[i],radial(.024,.76,i*Math.PI/16),.006,0xaab4af,S.steel,3)
  }
  batch.bar(p(0,2.603,0),p(0,2.724,0),.042,bronze,S.steel,5,.022)
}

function rastattEntrance(root,f,s,track){
  const {width:w,at,batch,ledge,rect}=f,x=w*.5,c=s.stone
  const h=track?12.227:12.142,ridge=track?17.747:17.924
  if(!track){
    umbrellaFountain(f)
    ledge(x,.055,10.38,.096,1.448,0xafa79a)
    ledge(x,.127,10.18,.076,.851,0xbfb5a5)
  }
  for(const sign of [-1,1]){
    const u=x+sign*(x-.35)
    ledge(u,h*.5,.652,h,.157,c)
    for(let k=0;k<11;k++)ledge(u,.799+.483*k,.768,.114,.233,tint(c,1.15))
    ledge(u,11.798,.89,.142,.342,tint(c,1.17))
    ledge(u,12.129,1.034,.137,.381,c)
    batch.bar(at(u,12.18,.167),at(u,12.626,.167),.17,c,S.concrete,8,.117)
    batch.sphere(...at(u,12.61,.17),.205,.213,.206,c,S.concrete,6)
    batch.bar(at(u,12.165,.276),at(x,ridge-.096,.276),.169,c,S.concrete,4)
    const flower=x+sign*2.48
    batch.bar(at(flower,12.708,.081),at(flower,12.708,.164),.41,c,S.concrete,10)
    batch.bar(at(flower,12.708,.165),at(flower,12.708,.177),.244,0x41362e,S.steel,10)
    rect(flower,12.708,.138,1.065,.194,c)
    rect(flower,12.708,1.065,.138,.195,c)
  }
  for(const j of [-1,0,1]){
    const u=x+j*w*.279
    ledge(u,1.853,2.647,3.429,.088,c)
    screen(f,u,.174,3.344,2.24,2,[2.849],0x483a31,true,.105)
    pairedDoor(f,u,2.178,2.856,0x584336,.14,true)
    if(!track){
      arch(f,u,3.502,1.133,1.146,c,s.wall,S.concrete,.223,.201)
      if(!j)stationMark(root,f,u,3.986,.885,.199)
    }
    sash(f,u,6.811,9.332,1.875,c,true,j!==1)
    carvedLintel(f,u,9.762,c)
  }
  for(const [y,thick,d] of [[3.46,.094,.145],[5.74,.092,.146],[6.434,.16,.17],[6.595,.121,.339],[9.406,.113,.051]]){
    ledge(x,y,w,thick,d,tint(c,1.086))
  }
  sash(f,x,11.97,13.739,1.577,c,true,true)
  pediment(f,x,13.973,1.207,.788,c,.236)
  const top=ridge+.464
  ledge(x,top-.934,1.808,1.941,.328,c,S.concrete,-.347)
  ledge(x,top-.953,1.42,1.379,.366,tint(c,1.146))
  ledge(x,top,2.152,.167,.437,c,S.concrete,-.411)
  arch(f,x,top+.07,.883,.739,c,tint(c,.799),S.concrete,.135,.437)
  batch.bar(at(x,top-.958,.376),at(x,top-.958,.424),.536,tint(c,.813),S.concrete,20)
  if(track)batch.bar(at(x,top-.958,.427),at(x,top-.958,.466),.364,tint(c,1.03),S.concrete,10)
  else batch.clock(at,x,top-.958,.929,.435,1)
}

// The track-side gable is split down the ridge in the survey. Use one
// continuous frame for the arches, window pairs and gable understory.
function rastatt(root,f,i,s,doors,signage,m,points,wallFrame){
  if(i===19)return
  const {width:w,height:h,ledge,rect}=f,c=s.stone
  rect(w/2,.414,w,.83,.016,tint(c,.68),S.concrete)
  if(i===11||i===18){
    const side=i===18
    const front=side?wallFrame(f.batch,points[m.facades[18][0]],points[m.facades[19][1]],h):f
    rastattEntrance(root,front,s,side)
    return
  }
  if(w<1.58)return
  cornice(f,h-.033,c,false)
  for(const y of [3.39,5.591,6.231]){
    ledge(w/2,y,w,.123,y>6?.153:.044,tint(c,1.07))
  }
  const n=Math.max(1,Math.round(w/3.021)),bay=w/n
  for(let j=0;j<n;j++){
    const x=(j+.5)*bay
    const pair=w>6.1
    sash(f,x,6.496,Math.min(h-.946,9.172),pair?1.832:1.174,c,pair,(i+j*3)%9===0)
    if(doors.every(u=>Math.abs(u-x)>1.773))arcade(f,c,x,Math.min(bay*.596,1.704),false,j%5===1,true)
  }
  for(const x of doors)arcade(f,c,x,1.929,true,true,true)
  for(const x of [.224,w-.224])rect(x,h/2,.388,h,.026,c,S.concrete)
  f.batch.bar(f.at(.329,.189,.128),f.at(.329,h-.137,.128),.065,s.gutter,S.steel,5)
  if(i===m.front)signage(root,f,s,m.name,w*.5,3.324)
}

export function historicFront(root,f,i,doors,signage,s,m,points,wallFrame){
  if(s.key==='w63209118')oos(root,f,i,s,doors,signage,m.name)
  else if(s.key==='w233827347')rastatt(root,f,i,s,doors,signage,m,points,wallFrame)
  else return false
  return true
}

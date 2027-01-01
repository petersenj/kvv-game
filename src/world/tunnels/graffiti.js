import { CanvasTexture,Float32BufferAttribute,Group,NoColorSpace } from 'three'
import { Batch,S,random } from '../../rendering/geometry.js'
import { tunnelGrade } from './line-tunnels-grade.js'
import { arrow,styles,writing } from './graffiti-letters.js'
import { friedrichstalMotifs,friedrichstalSheets } from './graffiti-friedrichstal.js'

// Invented pieces in the tram underpasses, and on the walls in
// Hagsfeld and Friedrichstal. Every underpass has eight
// pieces of its own for the ramp walls and up to four for the bore, each four
// times as wide as it is high.
const W=1024,H=256,step=2,outside=8
export const sheets={
  ...friedrichstalSheets,
  // Oststadt: Schloss Gottesaue, the clubs and studios in the old
  // Schlachthof, the university, and the tram depot on Tullastraße.
  Weinweg:{
    seed:417,ink:'#1c1b3a',
    pieces:[
      ['Fächerstadt',['#ffe14a','#ff7a2f','#e4002c']],
      ['trams'],
      ['GOTTESAUE',['#ffe3f1','#ff6fa8','#8e2f8f']],
      ['palace'],
      ['OSTSTADT',['#ffb02e','#ff5a36','#c2185b']],
      ['houses'],
      ['ALTER SCHLACHTHOF',['#d9ff5b','#22c58b','#0a6c8f']],
      ['music'],
      ['TULLA',['#bff4ff','#2ea8ff','#2440c8']],
      ['bikes'],
      ['CAMPUS',['#d2ffb8','#1fc7a0','#14746f']],
      ['science']
    ]},
  // Nordweststadt: the Alter Flugplatz, once an airfield and now a nature
  // reserve with sandy grassland, skylarks and grazing donkeys.
  'Franz-Lust-Straße':{
    seed:925,ink:'#0c1a3f',
    pieces:[
      ['NORDWESTSTADT',['#7dfcff','#22a7ff','#2456d6']],
      ['biplanes'],
      ['airship'],
      // The line colour of the S1.
      ['S1',['#e6fff2','#35d892','#008754']],
      ['187',['#ffc1e3','#ff4fa3','#8e2bff']],
      ['runway'],
      ['larks'],
      ['ALTER FLUGPLATZ',['#fff36b','#ff9d2e','#ff3d5a']],
      ['donkeys'],
      ['gliders'],
      ['185',['#ffc1e3','#8e2bff','#ff4fa3']],
    ]},
  // Eggenstein: the Rhine meadows with their birds and flowers.
  'Linkenheimer Landstraße':{
    seed:271,ink:'#0d3b3f',
    pieces:[
      ['Eggenstein',['#fff07a','#ffb300','#ff5b2e']],
      ['fish'],
      ['NEUREUT',['#a4ffde','#13c2b3','#1565c0']],
      ['sunflowers'],
      ['RHEIN',['#c9f4ff','#35b6ff','#2541c9']],
      ['heron'],
      ['HARDT',['#e4ff70','#58c93b','#0d7d4f']],
      ['waves'],
      ['EGG-LEO',['#f1ff8a','#7ed957','#00a676']],
      ['dragonflies']
    ]},
  // The street is named after Jena, the city of lenses and telescopes.
  'Hagsfeld Jenaer Straße':{
    seed:656,worn:.6,ink:'#17153f',
    pieces:[
      ['JENAER',['#fff27a','#ff9f1c','#e71d73']],
      ['telescopes'],
      ['WEITBLICK',['#c8fbff','#38b6ff','#5a35d6']],
      ['planets'],
      ['owls']
    ]},
  // Geroldsäcker is an old field name.
  'Hagsfeld Geroldsäcker':{
    seed:390,worn:.6,ink:'#2b1a10',
    pieces:[
      ['GEROLDSÄCKER',['#f6ff8f','#8bd130','#1d8a4a']],
      ['tractors'],
      ['hares'],
      ['ACKERGOLD',['#fff3a6','#ffb81c','#d9480f']],
      ['poppies'],
      ['S2',['#f3c4ff','#b04bd8','#5b1a8c']]
    ]},
  // The trams stop right beside the main line through the Rhine valley.
  'Hagsfeld Bahnhof':{
    seed:531,worn:.6,ink:'#101a35',
    pieces:[
      ['HAGSFELD',['#ffe45c','#ff6b35','#c9184a']],
      ['locomotives'],
      ['RHEINTALBAHN',['#d4fff4','#1cc8b0','#0b5f8a']],
      ['signals'],
      ['FERNWEH',['#ffe0f0','#ff5fa2','#7b2cbf']]
    ]}
}

function blob(g,x,y,r,fill,ink,width=7){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2)
  g.fillStyle=fill;g.fill()
  if(ink){g.lineWidth=width;g.strokeStyle=ink;g.stroke()}
}
function shape(g,points,fill,ink,width=7){
  g.beginPath()
  for(const [i,p]of points.entries())p.length===2?(i?g.lineTo(...p):g.moveTo(...p)):g.bezierCurveTo(...p)
  g.closePath()
  g.fillStyle=fill;g.fill()
  if(ink){g.lineWidth=width;g.strokeStyle=ink;g.stroke()}
}
function star(g,x,y,r,fill,ink,points=4,inner=.3){
  shape(g,Array.from({length:points*2},(_,i)=>{
    const a=i*Math.PI/points-Math.PI/2,d=i%2?r*inner:r
    return [x+d*Math.cos(a),y+d*Math.sin(a)]
  }),fill,ink,5)
}
// Sprayed cloud behind a piece, with a few drops around it.
function cloud(g,r,colours,ink){
  for(const [outline,grow]of [[ink,7],[null,0]])for(let i=0;i<13;i++){
    const x=98+i*69,y=128+(i%2?24:-24),d=64+(i*37%5)*5
    g.beginPath();g.arc(x,y,d+grow,0,Math.PI*2)
    g.fillStyle=outline||colours[0];g.fill()
  }
  for(let i=0;i<38;i++){
    g.globalAlpha=.3+r()*.5
    blob(g,70+r()*884,45+r()*166,3+r()*17,colours[1+Math.floor(r()*(colours.length-1))])
  }
  g.globalAlpha=1
}
function drips(g,r,colour,count=7){
  g.strokeStyle=colour;g.lineCap='round'
  for(let i=0;i<count;i++){
    const x=110+r()*804,y=185+r()*15
    g.lineWidth=4+r()*4
    g.beginPath();g.moveTo(x,y);g.lineTo(x,y+18+r()*30);g.stroke()
  }
}

// Night sky with stars, for the pieces about astronomy.
function night(g,r,[top,middle,bottom],ink){
  const sky=g.createLinearGradient(0,10,0,246)
  sky.addColorStop(0,top);sky.addColorStop(.6,middle);sky.addColorStop(1,bottom)
  shape(g,[[20,236],[44,20],[984,26],[1004,236]],sky,ink,9)
  for(let i=0;i<34;i++){
    const x=60+r()*900,y=36+r()*170
    if(i%5)blob(g,x,y,1.5+r()*3,'#fff8d6')
    else star(g,x,y,9+r()*9,'#fff8d6')
  }
}

function trace(g,rings){
  g.beginPath()
  for(const ring of rings){
    for(const [i,p]of ring.entries())i?g.lineTo(...p):g.moveTo(...p)
    g.closePath()
  }
}
function* lettering(g,r,text,[light,middle,dark],ink,index){
  cloud(g,r,[dark,middle,light],ink)
  drips(g,r,middle)
  g.lineJoin='round';g.lineCap='round'
  // The last word is the large one. Others stand above it.
  const words=text.split(' '),main=words.pop(),style=styles[(index/2|0)%styles.length]
  const dots=/[ÄÖÜäöü]/.test(main)?26:0,top=words.length?92:46+dots
  const box={x:84,y:top,w:words.length?856:830,h:(words.length?206:198)-top}
  const letters=writing(main,box,r,style)
  const over=words.length?writing(words.join('-'),{x:120,y:26,w:420,h:52},r,'wedge',.86):[]
  const flourish=[index%4?arrow([[880,214],[640,232],[400,224],[190,234]],15):
    arrow([[900,170],[956,150],[950,96],[966,52]],17)]
  const all=[...letters,...over].map(l=>l.strokes.map(q=>q.ring))
  // Block shadow and thick outline behind everything.
  for(let d=14;d>=0;d-=2){
    g.save();g.translate(-d*.8,d*.8);g.strokeStyle=g.fillStyle=ink
    for(const [rings,width]of [...all.map(q=>[q,20]),[flourish,12]]){trace(g,rings);g.lineWidth=width;g.stroke();g.fill()}
    g.restore()
    yield
  }
  trace(g,flourish);g.fillStyle=light;g.fill()
  for(const rings of all){trace(g,rings);g.lineWidth=12;g.strokeStyle='#fffdf2';g.stroke()}
  for(const [group,y,h]of [[letters,box.y,box.h],[over,24,56]])for(const {strokes,weight}of group){
    const rings=strokes.map(q=>q.ring),fade=g.createLinearGradient(0,y-8,0,y+h+8)
    fade.addColorStop(.05,light);fade.addColorStop(.5,middle);fade.addColorStop(1,dark)
    trace(g,rings);g.lineWidth=7;g.strokeStyle=ink;g.stroke()
    g.save();trace(g,rings);g.fillStyle=fade;g.fill();g.clip()
    pattern(g,r,rings,y,h,index/2|0,light,dark)
    // Light catches the upper left of every stroke.
    g.strokeStyle='#ffffff';g.globalAlpha=.85;g.lineWidth=Math.max(2,weight*.1)
    for(const {path}of strokes){
      const from=Math.round(path.length*.1),line=path.slice(from,Math.max(from+3,Math.round(path.length*.46)))
      g.beginPath()
      for(const [i,[px,py]]of line.entries())g[i?'lineTo':'moveTo'](px-weight*.24,py-weight*.2)
      g.stroke()
    }
    g.restore()
    yield
  }
  for(let i=0;i<4;i++)star(g,130+i*230+r()*90,40+dots+r()*30,9+r()*9,'#ffffff')
}
// Decoration inside the letters: bubbles, slanting bars or a jagged edge.
function pattern(g,r,rings,y,h,kind,light,dark){
  const xs=rings.flat().map(p=>p[0]),a=Math.min(...xs),b=Math.max(...xs)
  g.globalAlpha=.5
  if(kind%3===0)for(let i=0;i<9;i++)blob(g,a+r()*(b-a),y+h*(.5+r()*.55),h*(.02+r()*.05),i%3?light:dark)
  else if(kind%3===1){
    g.strokeStyle=dark;g.lineWidth=h*.035
    for(let k=0;k<9;k++){const v=y+h*(.48+k*.075);g.beginPath();g.moveTo(a-9,v+h*.12);g.lineTo(b+9,v-h*.1);g.stroke()}
  }else{
    const edge=[[a-9,y+h*1.2]]
    for(let i=0;i<=8;i++)edge.push([a-9+(b-a+18)*i/8,y+h*(i%2?.55:.74)])
    shape(g,[...edge,[b+9,y+h*1.2]],dark)
  }
  g.globalAlpha=1
}
// Others have left a quick marker tag on the oldest pieces.
function tag(g,r,text){
  const x=120+r()*560,letters=writing(text,{x,y:120+r()*40,w:210,h:62},r,'wave')
  g.lineJoin=g.lineCap='round';g.lineWidth=7;g.strokeStyle=r()<.5?'#f4f1e6':'#15161c'
  for(const {strokes}of letters)for(const {path}of strokes){
    g.beginPath();for(const [i,p]of path.entries())g[i?'lineTo':'moveTo'](...p);g.stroke()
  }
  g.beginPath();g.moveTo(x-10,216);g.quadraticCurveTo(x+110,188,x+236,206);g.stroke()
}

// From fresh paint to nearly washed off, spread evenly over a site.
export function wear(site,index){
  const {seed,pieces,worn=.8}=sheets[site],n=pieces.length
  return .12+worn*((index*7+seed)%n)/(n-1)
}

function leaf(g,x,y,r,turn,fill,ink){
  g.save();g.translate(x,y);g.rotate(turn)
  shape(g,Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,d=i%2?r*.62:r
    return [d*Math.cos(a),d*Math.sin(a)]
  }),fill,ink,6)
  g.lineWidth=4;g.beginPath();g.moveTo(-r*.8,0);g.lineTo(r*.6,0);g.stroke()
  g.restore()
}
function eyes(g,x,y,r,ink){
  for(const d of [-1,1]){
    blob(g,x+d*r*1.05,y,r,'#ffffff',ink,6)
    blob(g,x+d*r*1.05+r*.25,y+r*.1,r*.45,ink)
  }
}

const motifs={
  ...friedrichstalMotifs({blob,shape,cloud,night,eyes,writing}),
  biplanes(g,r,ink){
    cloud(g,r,['#4cc3ff','#dff5ff','#8fdcff'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#e4002c','#ffd000','#19a86b'][i]
      g.save();g.translate(x,130);g.rotate([-.1,.04,-.06][i])
      shape(g,[[84,-6],[126,-54],[146,-52],[134,12]],fill,ink,8)
      shape(g,[[-104,-26],[-40,-36,40,-28,138,2],[138,16],[40,40,-60,44,-104,26]],fill,ink,8)
      g.strokeStyle=ink;g.lineWidth=7
      for(const u of [-62,-6]){g.beginPath();g.moveTo(u,-66);g.lineTo(u+8,30);g.stroke()}
      for(const y of [-74,22])shape(g,[[-92,y],[34,y],[34,y+18],[-92,y+18]],'#fff6d8',ink,7)
      blob(g,32,-44,17,'#ffd9a0',ink,6);blob(g,26,-46,7,'#ffffff',ink,4)
      g.lineWidth=7;g.beginPath();g.moveTo(-60,42);g.lineTo(-56,72);g.stroke()
      blob(g,-56,78,16,'#ffffff',ink,8)
      g.beginPath();g.ellipse(-116,0,9,62,0,0,Math.PI*2)
      g.fillStyle='#c98b4a';g.fill();g.lineWidth=6;g.stroke()
      blob(g,-116,0,11,'#ffffff',ink,5)
      g.restore()
    }
  },
  airship(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,246)
    sky.addColorStop(0,'#2456d6');sky.addColorStop(.6,'#ff8fb1');sky.addColorStop(1,'#ffd873')
    shape(g,[[20,236],[60,24],[968,18],[1004,236]],sky,ink,9)
    for(const [x,y]of [[130,190],[865,196],[640,214],[330,216]])for(const [u,d]of [[-34,20],[0,29],[36,19]])blob(g,x+u,y,d,'#fff4e2')
    for(const d of [-1,1])shape(g,[[720,112+d*24],[800,112+d*82],[850,112+d*78],[826,112]],'#e4002c',ink,8)
    g.beginPath();g.ellipse(490,112,340,72,0,0,Math.PI*2)
    g.fillStyle='#eef4fb';g.fill();g.save();g.clip()
    g.fillStyle='#ffd000';g.fillRect(140,98,700,28)
    g.strokeStyle='#9fb4cc';g.lineWidth=5
    for(const k of [.35,.7]){g.beginPath();g.ellipse(490,112,340,72*k,0,0,Math.PI*2);g.stroke()}
    g.restore()
    g.lineWidth=9;g.strokeStyle=ink;g.beginPath();g.ellipse(490,112,340,72,0,0,Math.PI*2);g.stroke()
    eyes(g,226,100,17,ink)
    shape(g,[[400,184],[570,184],[548,218],[424,218]],'#e4002c',ink,8)
    g.fillStyle='#fff6b0';for(let k=0;k<4;k++)g.fillRect(430+k*30,192,18,14)
  },
  // The runway between hangars and a windsock.
  runway(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,150)
    sky.addColorStop(0,'#7b2ff7');sky.addColorStop(.6,'#ff5d8f');sky.addColorStop(1,'#ffc53d')
    shape(g,[[20,236],[44,20],[984,26],[1004,236]],sky,ink,9)
    shape(g,[[24,234],[32,128],[992,128],[1002,234]],'#d9c25a',ink,7)
    blob(g,512,118,44,'#fff07a')
    shape(g,[[474,128],[550,128],[800,234],[224,234]],'#4a4f66',ink,8)
    for(const [y,h,w]of [[138,10,7],[158,18,12],[188,34,20]])
      shape(g,[[512-w*.4,y],[512+w*.4,y],[512+w*.6,y+h],[512-w*.6,y+h]],'#ffffff')
    for(const [x,c]of [[150,'#29b6c9'],[310,'#ff7a3d']]){
      shape(g,[[x-68,160],[x-68,112],[x-60,50,x+60,50,x+68,112],[x+68,160]],c,ink,8)
      shape(g,[[x-44,160],[x-44,112],[x+44,112],[x+44,160]],'#26346e',ink,6)
    }
    g.strokeStyle=ink;g.lineWidth=10;g.beginPath();g.moveTo(770,186);g.lineTo(770,48);g.stroke()
    for(let k=0;k<5;k++){
      const x=774+k*31,a=25-k*3,c=a-3
      shape(g,[[x,64+k*4-a],[x+31,68+k*4-c],[x+31,68+k*4+c],[x,64+k*4+a]],k%2?'#ffffff':'#ff3d2e',ink,6)
    }
    for(let i=0;i<14;i++){
      const x=i<7?60+i*24:826+(i-7)*24,y=206+(i*7%4)*6
      g.strokeStyle=i%2?'#5f9e3a':'#8a7a26';g.lineWidth=6
      for(const d of [-7,0,7]){g.beginPath();g.moveTo(x,y+16);g.lineTo(x+d,y-8);g.stroke()}
    }
  },
  larks(g,r,ink){
    cloud(g,r,['#ffd95a','#fff4bd','#ffab4a'],ink)
    for(const [i,x]of [185,512,839].entries()){
      const wing=['#ff7a3d','#2ea8ff','#e0357f'][i]
      g.save();g.translate(x,142);g.rotate([-.2,-.05,-.24][i]);g.scale(.9,.9)
      shape(g,[[56,2],[134,-20],[126,8],[138,32],[60,26]],'#7a4b2a',ink,7)
      shape(g,[[-6,-14],[20,-60,60,-100,104,-106],[92,-60,72,-20,44,8]],wing,ink,8)
      shape(g,[[-104,-22],[-92,-66,-36,-62,-14,-32],[30,-26,64,-8,72,12],[40,58,-60,64,-86,8],[-98,2,-106,-8,-104,-22]],'#c58a52',ink,8)
      shape(g,[[-76,14],[-50,56,20,54,48,24],[10,26,-40,26,-76,14]],'#fff0d0')
      shape(g,[[-70,-54],[-50,-88],[-34,-46]],'#7a4b2a',ink,6)
      shape(g,[[-14,-8],[26,-20,58,6,82,30],[40,42,-2,30,-14,-8]],wing,ink,7)
      shape(g,[[-102,-28],[-138,-22],[-101,-10]],'#ffb000',ink,6)
      blob(g,-74,-28,11,'#ffffff',ink,4);blob(g,-77,-27,5,ink)
      g.restore()
    }
  },
  donkeys(g,r,ink){
    cloud(g,r,['#9be15d','#dcff9e','#57b847'],ink)
    g.save();g.translate(0,17);g.scale(1,.93)
    for(const [i,x]of [200,522,844].entries()){
      const fill=['#8f9bb3','#a8795a','#6f7fd1'][i]
      for(const u of [-28,2,66,92])shape(g,[[x+u,160],[x+u+20,160],[x+u+18,232],[x+u+2,232]],fill,ink,7)
      g.lineCap='round'
      g.strokeStyle=ink;g.lineWidth=8;g.beginPath();g.moveTo(x+112,120);g.quadraticCurveTo(x+138,140,x+130,176);g.stroke()
      blob(g,x+130,182,9,ink)
      shape(g,[[x-76,64],[x-30,56],[x-10,96,x+40,92,x+90,96],[x+132,104,x+124,178,x+92,178],[x-26,178],[x-52,174,x-56,130,x-76,112]],fill,ink,8)
      for(const [u,lean]of [[-86,-14],[-58,8]])
        shape(g,[[x+u-10,54],[x+u-20+lean,20,x+u-8+lean,4,x+u+lean,6],[x+u+16+lean,10,x+u+16,34,x+u+12,54]],fill,ink,7)
      shape(g,[[x-102,50],[x-46,46],[x-34,90,x-70,104,x-96,136],[x-122,150,x-154,136,x-146,112],[x-134,90,x-122,66,x-102,50]],fill,ink,8)
      shape(g,[[x-128,96],[x-104,104,x-100,118,x-98,134],[x-122,146,x-150,134,x-144,112],[x-140,104,x-136,100,x-128,96]],'#fff0d8',ink,6)
      blob(g,x-128,116,4,ink);blob(g,x-88,74,12,'#ffffff',ink,5);blob(g,x-91,76,5,ink)
    }
    g.restore()
    g.strokeStyle='#1c7a34';g.lineWidth=7
    for(let i=0;i<30;i++){const x=54+i*32;g.beginPath();g.moveTo(x,242);g.lineTo(x+(i%3-1)*7,220);g.stroke()}
  },
  // Paper planes with looping trails.
  gliders(g,r,ink){
    cloud(g,r,['#ff5d8f','#ffb3c9','#7a3df0'],ink)
    g.lineCap='round'
    for(const [i,x]of [190,512,834].entries()){
      const y=[110,132,104][i],fill=['#ffffff','#fff36b','#7dfcff'][i],fold=['#b9c8e6','#f2a900','#1f9fd6'][i]
      g.strokeStyle='#ffffff';g.lineWidth=6;g.setLineDash([14,15])
      g.beginPath();g.moveTo(x-128,y+84);g.bezierCurveTo(x+60,y+130,x+20,y+10,x-36,y+48);g.bezierCurveTo(x-76,y+82,x-6,y+96,x+8,y+36);g.stroke()
      g.setLineDash([])
      g.save();g.translate(x+22,y);g.rotate(-.12)
      shape(g,[[104,-46],[-92,-28],[-40,4]],fill,ink,8)
      shape(g,[[104,-46],[-40,4],[-32,58]],fold,ink,8)
      shape(g,[[104,-46],[-8,16],[44,54]],fill,ink,8)
      g.restore()
    }
  },
  trams(g,r,ink){
    cloud(g,r,['#38bdf8','#c4ecff','#1d7fd1'],ink)
    g.fillStyle=ink;g.fillRect(40,216,944,9)
    for(const [i,x]of [60,372,684].entries()){
      // Three coupled cars. The first one has a face.
      shape(g,[[x+30,50],[x+288,50],[x+288,196],[x,196],[x,120],[x,80,x+8,50,x+30,50]],'#ffcf1f',ink,9)
      g.fillStyle='#e4002c';g.fillRect(x+5,164,278,28)
      g.fillStyle='#dff6ff';g.lineWidth=6;g.strokeStyle=ink
      for(let k=0;k<4;k++){
        if(!i&&!k)continue
        g.fillRect(x+24+k*66,74,46,60);g.strokeRect(x+24+k*66,74,46,60)
      }
      if(!i)eyes(g,x+48,104,20,ink)
      for(const u of [56,100,190,234])blob(g,x+u,204,17,'#8b95a7',ink,6)
      g.lineWidth=7;g.beginPath();g.moveTo(x+120,50);g.lineTo(x+150,24);g.lineTo(x+180,50);g.stroke()
      g.beginPath();g.moveTo(x+124,21);g.lineTo(x+176,21);g.stroke()
    }
  },
  // Three storeys between round corner towers with steep caps.
  palace(g,r,ink){
    cloud(g,r,['#7b4dff','#ffd45e','#c9a7ff'],ink)
    shape(g,[[290,92],[330,40],[694,40],[734,92]],'#d94f4f',ink,8)
    shape(g,[[290,92],[734,92],[734,226],[290,226]],'#fff0cf',ink,8)
    for(const x of [250,512,774]){
      const w=x===512?48:52
      shape(g,[[x-w,78],[x+w,78],[x+w,226],[x-w,226]],'#ffd9a0',ink,8)
      shape(g,[[x-w-9,78],[x-w+8,58,x-16,46,x,10],[x+16,46,x+w-8,58,x+w+9,78]],'#d94f4f',ink,8)
    }
    g.fillStyle='#3558c9';g.lineWidth=4;g.strokeStyle=ink
    for(const y of [100,142,184])for(const x of [230,270,325,365,405,445,492,532,579,619,659,699,754,794]){
      if(y===184&&x>480&&x<540)continue
      g.fillRect(x-9,y,18,25);g.strokeRect(x-9,y,18,25)
    }
    shape(g,[[494,226],[494,196],[494,176,530,176,530,196],[530,226]],'#8a4a1c',ink,5)
    for(const x of [120,905]){
      blob(g,x,140,52,'#38b349',ink,8);blob(g,x-14,124,15,'#a6db3c')
      g.fillStyle=ink;g.fillRect(x-8,190,16,38)
    }
  },
  // Townhouses around a church with a pointed steeple.
  houses(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,246)
    sky.addColorStop(0,'#3b1fa8');sky.addColorStop(.55,'#ff4d84');sky.addColorStop(1,'#ffc53d')
    shape(g,[[20,236],[44,20],[984,26],[1004,236]],sky,ink,9)
    blob(g,800,82,40,'#fff07a')
    const colours=['#ffd23d','#29b6c9','#ff7a3d','#a8dc4a','#ff8fb8','#6d8bff']
    for(let i=0;i<8;i++){
      const x=42+i*117+(i>3?9:0),h=[104,122,96,114,118,98,124,106][i],y=230-h
      shape(g,[[x-3,y],[x+16,y-30],[x+93,y-30],[x+112,y]],'#7d2f3c',ink,7)
      shape(g,[[x,230],[x,y],[x+109,y],[x+109,230]],colours[i%6],ink,7)
      for(let k=0;k<3;k++)for(let v=y+14;v<205;v+=36){
        g.fillStyle=(i+k+Math.round(v))%3?'#26346e':'#fff6b0'
        g.fillRect(x+14+k*32,v,18,23)
      }
    }
    shape(g,[[474,230],[474,104],[512,12],[550,104],[550,230]],'#b5533c',ink,8)
    shape(g,[[470,106],[512,12],[554,106]],'#2f9e83',ink,7)
    blob(g,512,136,18,'#fff6d8',ink,5)
    g.lineWidth=5;g.beginPath();g.moveTo(512,125);g.lineTo(512,136);g.lineTo(521,141);g.stroke()
    shape(g,[[496,230],[496,192],[496,170,528,170,528,192],[528,230]],'#4a2030',ink,5)
  },
  music(g,r,ink){
    cloud(g,r,['#ff3d7f','#ffd23d','#7a1fd1'],ink)
    for(const x of [170,854]){
      shape(g,[[x-66,22],[x+66,22],[x+66,234],[x-66,234]],'#2d2a5c',ink,10)
      blob(g,x,78,34,'#22d3c5',ink,7);blob(g,x,78,12,'#ffffff')
      blob(g,x,168,50,'#ffd23d',ink,8);blob(g,x,168,19,'#ff3d7f',ink,6)
    }
    for(const [i,x]of [330,474,650].entries()){
      const y=[172,186,168][i],fill=['#5ef0ff','#fff36b','#a6ff5e'][i]
      for(const [colour,width]of [[ink,27],[fill,13]]){
        g.strokeStyle=colour;g.lineWidth=width;g.lineCap='round';g.lineJoin='round'
        g.beginPath();g.moveTo(x+22,y);g.lineTo(x+22,y-112)
        if(i===1)g.quadraticCurveTo(x+38,y-76,x+64,y-70)
        else{g.lineTo(x+88,y-126);g.lineTo(x+88,y-14)}
        g.stroke()
        for(const d of i===1?[0]:[0,66]){
          g.beginPath();g.ellipse(x+d,y-d*.21,20+width*.35,12+width*.35,-.35,0,Math.PI*2)
          g.fillStyle=colour;g.fill()
        }
      }
    }
  },
  // The bicycle goes back to the running machine by Karl Drais.
  bikes(g,r,ink){
    cloud(g,r,['#ffe04a','#fff7b8','#ffab2e'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#e4002c','#1583e0','#18a558'][i]
      for(const d of [-1,1]){
        g.strokeStyle=ink;g.lineWidth=5
        for(let k=0;k<6;k++){
          const a=k*Math.PI/6
          g.beginPath();g.moveTo(x+d*70-50*Math.cos(a),168-50*Math.sin(a))
          g.lineTo(x+d*70+50*Math.cos(a),168+50*Math.sin(a));g.stroke()
        }
        g.lineWidth=13;g.beginPath();g.arc(x+d*70,168,52,0,Math.PI*2);g.stroke()
        g.strokeStyle='#ffffff';g.lineWidth=4;g.stroke()
      }
      g.lineCap='round';g.lineJoin='round'
      for(const [colour,width]of [[ink,23],[fill,12]]){
        g.strokeStyle=colour;g.lineWidth=width
        g.beginPath();g.moveTo(x-70,168);g.lineTo(x-34,92);g.lineTo(x+44,92);g.lineTo(x-4,168);g.closePath()
        g.moveTo(x-4,168);g.lineTo(x-42,70);g.moveTo(x+70,168);g.lineTo(x+36,60);g.lineTo(x+66,48);g.stroke()
      }
      g.strokeStyle=ink;g.lineWidth=18;g.beginPath();g.moveTo(x-64,66);g.lineTo(x-24,66);g.stroke()
      blob(g,x-4,168,13,'#ffffff',ink,6)
    }
  },
  // Heinrich Hertz found radio waves at the university in Karlsruhe.
  science(g,r,ink){
    cloud(g,r,['#243b9f','#35d0ff','#8a4dff'],ink)
    for(const [colour,width]of [[ink,25],['#fff36b',12]]){
      g.strokeStyle=colour;g.lineWidth=width;g.lineJoin='round';g.lineCap='round'
      g.beginPath()
      for(let x=300;x<=724;x+=4)g.lineTo(x,128+72*Math.sin((x-300)*Math.PI/53)*Math.sin((x-300)*Math.PI/424))
      g.stroke()
    }
    for(let i=0;i<3;i++)for(const [colour,width]of [[ink,17],[['#ff5d8f','#5ef0ff','#a6ff5e'][i],8]]){
      g.strokeStyle=colour;g.lineWidth=width
      g.beginPath();g.ellipse(170,128,104,36,i*Math.PI/3,0,Math.PI*2);g.stroke()
    }
    blob(g,170,128,21,'#ffd23d',ink,7)
    shape(g,[[828,28],[880,28],[880,100],[944,218],[764,218],[828,100]],'#eafcff',ink,9)
    shape(g,[[803,146],[905,146],[940,214],[768,214]],'#2fe0a0')
    for(const [x,y,d]of [[835,184,13],[872,170,9],[885,198,11]])blob(g,x,y,d,'#d8fff0',ink,4)
    g.fillStyle=ink;g.fillRect(816,20,76,14)
  },
  fish(g,r,ink){
    cloud(g,r,['#17a8c9','#7ee8f2','#0f7fb5'],ink)
    for(const [i,x]of [185,512,840].entries()){
      const fill=['#ff8a2b','#ffe03b','#ff4f86'][i]
      shape(g,[[x+70,128],[x+140,66],[x+122,128],[x+140,190]],fill,ink,9)
      shape(g,[[x-110,128],[x-60,40,x+40,45,x+88,128],[x+40,211,x-60,216,x-110,128]],fill,ink,9)
      g.strokeStyle='#ffffff';g.lineWidth=8
      for(let k=0;k<3;k++){g.beginPath();g.arc(x-28+k*32,128,34,-.9,.9);g.stroke()}
      blob(g,x-60,112,17,'#ffffff',ink,6);blob(g,x-64,113,7,ink)
      for(let k=0;k<3;k++)blob(g,x-128-k*6,88-k*24,6+k*2,'#e8feff',ink,3)
    }
  },
  sunflowers(g,r,ink){
    cloud(g,r,['#4bb8ff','#bfeaff','#8fd6ff'],ink)
    for(let i=0;i<6;i++){
      const x=120+i*157,y=i%2?112:92
      g.strokeStyle=ink;g.lineWidth=20;g.beginPath();g.moveTo(x,y);g.lineTo(x,240);g.stroke()
      g.strokeStyle='#2fa84a';g.lineWidth=11;g.beginPath();g.moveTo(x,y);g.lineTo(x,238);g.stroke()
      leaf(g,x+30,206,26,-.4,'#5fcf4a',ink)
      star(g,x,y,82,'#ffcf24',ink,12,.66)
      blob(g,x,y,35,'#8a4a1c',ink,6)
      if(i%2)eyes(g,x,y-4,12,ink)
    }
  },
  heron(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,246)
    sky.addColorStop(0,'#ff7eb6');sky.addColorStop(.55,'#ffc55c');sky.addColorStop(1,'#1fb5ad')
    shape(g,[[24,226],[50,22],[980,32],[1000,236]],sky,ink,9)
    for(const [x,d]of [[270,1],[730,-1]]){
      g.save();g.translate(x,0);g.scale(d,1);g.lineCap='round'
      g.strokeStyle=ink;g.lineWidth=8
      for(const k of [-12,16]){g.beginPath();g.moveTo(k,150);g.lineTo(k,234);g.stroke()}
      for(const [colour,width]of [[ink,33],['#eef7ff',19]]){
        g.strokeStyle=colour;g.lineWidth=width
        g.beginPath();g.moveTo(45,130);g.bezierCurveTo(120,110,30,75,92,54);g.stroke()
      }
      shape(g,[[-120,158],[-70,70,40,86,66,128],[40,180,-40,182,-120,158]],'#6d8fd6',ink,8)
      shape(g,[[104,44],[186,58],[102,66]],'#ff8a1f',ink,6)
      blob(g,95,53,6,ink)
      g.restore()
    }
    g.lineCap='round'
    for(let i=0;i<24;i++){
      const x=50+i*40,top=130+r()*60
      g.strokeStyle=i%2?'#0f7a4c':'#4fc05a';g.lineWidth=8
      g.beginPath();g.moveTo(x,232);g.lineTo(x+8,top);g.stroke()
      if(i%3===0)blob(g,x+8,top,9,'#7a3f1d',ink,3)
    }
  },
  frogs(g,r,ink){
    cloud(g,r,['#2a9df4','#a5e3ff','#1c6fd1'],ink)
    for(const [i,x]of [185,512,839].entries()){
      const fill=['#7ed957','#ffd23d','#3ddc97'][i]
      g.beginPath();g.ellipse(x,216,132,22,0,0,Math.PI*2)
      g.fillStyle='#15803d';g.fill();g.lineWidth=7;g.strokeStyle=ink;g.stroke()
      for(const d of [-1,1]){
        blob(g,x+d*78,184,32,fill,ink,8)
        blob(g,x+d*42,62,30,fill,ink,8)
      }
      shape(g,[[x-94,150],[x-94,40,x+94,40,x+94,150],[x+90,224,x-90,224,x-94,150]],fill,ink,8)
      for(const d of [-1,1]){
        blob(g,x+d*42,64,19,'#ffffff',ink,5);blob(g,x+d*42+5,66,9,ink)
        blob(g,x+d*66,136,12,'#ff8fa3')
      }
      g.lineWidth=8;g.lineCap='round';g.strokeStyle=ink
      g.beginPath();g.arc(x,112,44,.35,Math.PI-.35);g.stroke()
    }
  },
  dragonflies(g,r,ink){
    cloud(g,r,['#ffe66d','#fff6bf','#ffb347'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#1fb5d6','#e0357f','#5d3be0'][i]
      g.save();g.translate(x,128);g.rotate([.12,-.14,.1][i])
      for(const [u,v,turn]of [[-20,-52,1.25],[34,-52,1.75],[-20,52,-1.25],[34,52,-1.75]]){
        g.beginPath();g.ellipse(u,v,60,21,turn,0,Math.PI*2)
        g.fillStyle='#d6fbff';g.fill();g.lineWidth=7;g.strokeStyle=ink;g.stroke()
      }
      for(let k=0;k<6;k++)blob(g,130-k*24,0,13+k*.8,k%2?'#ffffff':fill,ink,6)
      shape(g,[[-44,-22],[-10,-30,30,-24,34,0],[30,24,-10,30,-44,22]],fill,ink,8)
      blob(g,-64,0,27,fill,ink,8)
      for(const d of [-1,1])blob(g,-74,d*17,13,'#ffffff',ink,5)
      g.restore()
    }
  },
  telescopes(g,r,ink){
    night(g,r,['#17206b','#5b2bb5','#ff6f91'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#ffd23d','#2fd3c0','#ff7a3d'][i]
      g.strokeStyle=ink;g.lineWidth=11;g.lineCap='round'
      for(const u of [-44,0,44]){g.beginPath();g.moveTo(x,150);g.lineTo(x+u,232);g.stroke()}
      g.save();g.translate(x,130);g.rotate([-.42,-.3,-.5][i])
      shape(g,[[-104,-17],[-34,-17],[-34,17],[-104,17]],'#eef4fb',ink,8)
      shape(g,[[-40,-25],[42,-25],[42,25],[-40,25]],fill,ink,8)
      shape(g,[[36,-34],[106,-38],[106,38],[36,34]],fill,ink,8)
      g.beginPath();g.ellipse(106,0,11,38,0,0,Math.PI*2)
      g.fillStyle='#bdf3ff';g.fill();g.lineWidth=7;g.stroke()
      g.fillStyle='#ffffff';g.globalAlpha=.6;g.fillRect(-30,-17,62,8);g.globalAlpha=1
      g.restore()
      blob(g,x,148,13,'#ffffff',ink,6)
    }
  },
  planets(g,r,ink){
    night(g,r,['#120d4f','#2446b8','#27b5c9'],ink)
    for(const [x,y,d,fill,band]of [[150,132,64,'#ff9a3d','#ffd08a'],[392,96,40,'#3ddc97','#b5ffd9'],[610,146,70,'#ff5d8f','#ffb3c9'],[868,120,56,'#ffd23d','#fff3b0']]){
      const ringed=d===70
      if(ringed){g.strokeStyle=ink;g.lineWidth=26;g.beginPath();g.ellipse(x,y,122,30,-.22,Math.PI,Math.PI*2);g.stroke()
        g.strokeStyle='#ffe08a';g.lineWidth=13;g.stroke()}
      blob(g,x,y,d,fill)
      g.save();g.beginPath();g.arc(x,y,d,0,Math.PI*2);g.clip()
      g.strokeStyle=band;g.lineWidth=d*.2
      for(const v of [-.45,.05,.55]){g.beginPath();g.moveTo(x-d,y+v*d+8);g.quadraticCurveTo(x,y+v*d-10,x+d,y+v*d+6);g.stroke()}
      g.restore()
      g.beginPath();g.arc(x,y,d,0,Math.PI*2);g.strokeStyle=ink;g.lineWidth=8;g.stroke()
      if(ringed)for(const [colour,width]of [[ink,26],['#ffe08a',13]]){
        g.strokeStyle=colour;g.lineWidth=width;g.beginPath();g.ellipse(x,y,122,30,-.22,0,Math.PI);g.stroke()
      }
    }
    // A comet between the planets.
    shape(g,[[470,40],[386,22],[478,58]],'#fff6c9');star(g,488,52,24,'#ffffff',ink,5,.5)
  },
  owls(g,r,ink){
    night(g,r,['#2a1a6e','#7a3df0','#ff8fb1'],ink)
    g.strokeStyle=ink;g.lineCap='round';g.lineWidth=20;g.beginPath();g.moveTo(40,212);g.quadraticCurveTo(512,234,984,206);g.stroke()
    g.strokeStyle='#8a5a33';g.lineWidth=10;g.stroke()
    for(const [i,x]of [170,398,626,854].entries()){
      const fill=['#ff9a3d','#2fc4b2','#ffd23d','#ff6fa8'][i]
      for(const d of [-1,1])shape(g,[[x+d*22,54],[x+d*58,22],[x+d*62,78]],fill,ink,8)
      shape(g,[[x-68,112],[x-68,34,x+68,34,x+68,112],[x+72,216,x-72,216,x-68,112]],fill,ink,8)
      shape(g,[[x-36,140],[x-20,122,x+20,122,x+36,140],[x+34,206,x-34,206,x-36,140]],'#fff3d6',ink,5)
      g.strokeStyle=ink;g.lineWidth=5
      for(const v of [156,176])for(const u of [-16,0,16]){g.beginPath();g.arc(x+u,v,7,.2,Math.PI-.2);g.stroke()}
      for(const d of [-1,1]){
        blob(g,x+d*28,88,27,'#ffffff',ink,7);blob(g,x+d*28-d*4,90,12,ink);blob(g,x+d*28-d*8,85,4,'#ffffff')
        shape(g,[[x+d*66,104],[x+d*92,140,x+d*78,180,x+d*54,186]],fill,ink,7)
        blob(g,x+d*18,208,9,'#ffb000',ink,5)
      }
      shape(g,[[x-10,102],[x+10,102],[x,124]],'#ff7a1f',ink,5)
    }
  },
  tractors(g,r,ink){
    cloud(g,r,['#8fdcff','#ffffff','#c5efff'],ink)
    shape(g,[[30,240],[30,206],[300,186,700,218,994,196],[994,240]],'#a8692f',ink,7)
    for(const [i,x]of [185,512,839].entries()){
      const fill=['#e4002c','#2fa84a','#1583e0'][i]
      g.strokeStyle=ink;g.lineWidth=11;g.lineCap='round'
      g.beginPath();g.moveTo(x-72,104);g.lineTo(x-72,54);g.stroke()
      for(const [k,d]of [[0,9],[1,13],[2,17]])blob(g,x-76+k*22,40-k*9,d,'#ffffff',ink,4)
      shape(g,[[x+2,110],[x+12,34],[x+94,34],[x+98,110]],'#dff6ff',ink,8)
      shape(g,[[x-2,24],[x+106,24],[x+106,40],[x-2,40]],fill,ink,7)
      shape(g,[[x-118,104],[x+110,100],[x+110,170],[x-118,170]],fill,ink,8)
      g.fillStyle=ink;for(let k=0;k<4;k++)g.fillRect(x-106+k*15,118,7,36)
      for(const [u,v,d]of [[-78,186,34],[62,164,58]]){
        blob(g,x+u,v,d,'#3a3f52',ink,8);blob(g,x+u,v,d*.56,'#ffd23d',ink,6);blob(g,x+u,v,d*.18,ink)
        g.strokeStyle='#8b95a7';g.lineWidth=5
        for(let k=0;k<12;k++){const a=k*Math.PI/6;g.beginPath();g.moveTo(x+u+d*.72*Math.cos(a),v+d*.72*Math.sin(a));g.lineTo(x+u+d*.9*Math.cos(a+.15),v+d*.9*Math.sin(a+.15));g.stroke()}
      }
    }
  },
  hares(g,r,ink){
    cloud(g,r,['#ffd873','#fff3c4','#ff9f5a'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#b98252','#8f9bb3','#d9a066'][i]
      g.save();g.translate(x,148);g.rotate([-.12,.08,-.1][i])
      // Ears laid back in full run.
      for(const [u,lean]of [[-50,0],[-36,16]])
        shape(g,[[u-20,-34],[u-6,-78,u+46+lean,-104,u+74+lean,-96],[u+58+lean,-66,u+30,-38,u+8,-26]],fill,ink,7)
      shape(g,[[52,16],[96,22,130,42,142,62],[118,70,84,58,46,44]],fill,ink,7)
      shape(g,[[-52,14],[-92,30,-128,34,-142,28],[-134,50,-90,56,-34,42]],fill,ink,7)
      shape(g,[[-60,-14],[-20,-44,60,-52,96,-14],[112,22,70,50,20,40],[-20,46,-60,40,-70,12]],fill,ink,8)
      shape(g,[[-104,-6],[-100,-44,-50,-52,-34,-22],[-28,6,-60,22,-88,14],[-100,10,-106,4,-104,-6]],fill,ink,8)
      blob(g,108,-14,17,'#ffffff',ink,6);blob(g,-72,-22,10,'#ffffff',ink,4);blob(g,-74,-21,5,ink);blob(g,-104,-6,6,ink)
      g.restore()
    }
    g.lineCap='round';g.strokeStyle='#4f9e3a';g.lineWidth=8
    for(let i=0;i<32;i++){const x=46+i*30;g.beginPath();g.moveTo(x,244);g.lineTo(x+(i%3-1)*8,216-i%4*4);g.stroke()}
  },
  poppies(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,246)
    sky.addColorStop(0,'#38bdf8');sky.addColorStop(.6,'#fff1a8');sky.addColorStop(1,'#7cc243')
    shape(g,[[20,236],[44,20],[984,26],[1004,236]],sky,ink,9)
    g.lineCap='round'
    // Ears of corn between the flowers.
    for(let i=0;i<9;i++){
      const x=78+i*109,top=66+i%2*22
      g.strokeStyle='#c98b1e';g.lineWidth=7;g.beginPath();g.moveTo(x,234);g.quadraticCurveTo(x-6,150,x+8,top);g.stroke()
      for(let k=0;k<5;k++)for(const d of [-1,1]){
        g.beginPath();g.ellipse(x+5+d*9,top+k*15,6,12,d*.5,0,Math.PI*2)
        g.fillStyle='#ffcf3d';g.fill();g.lineWidth=4;g.strokeStyle=ink;g.stroke()
      }
    }
    for(let i=0;i<8;i++){
      const x=132+i*109,y=118+(i*5%3)*16
      g.strokeStyle='#1f7a3a';g.lineWidth=9;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+9,190,x,234);g.stroke()
      for(const [u,v]of [[-24,-4],[24,-4],[0,-25],[0,17]])blob(g,x+u,y+v,30,i%3?'#e8202a':'#ff5a36',ink,6)
      blob(g,x,y-2,14,'#2b1a10');for(let k=0;k<6;k++)blob(g,x+20*Math.cos(k),y-2+20*Math.sin(k),3,'#2b1a10')
    }
  },
  locomotives(g,r,ink){
    cloud(g,r,['#ff8f5a','#ffd9a0','#ffc06a'],ink)
    g.fillStyle=ink;g.fillRect(36,218,952,9)
    // An electric engine and two freight cars with containers.
    shape(g,[[64,196],[56,150],[84,66],[352,66],[380,150],[372,196]],'#e4002c',ink,9)
    shape(g,[[92,82],[128,82],[128,126],[74,126]],'#dff6ff',ink,6)
    shape(g,[[344,82],[308,82],[308,126],[362,126]],'#dff6ff',ink,6)
    g.fillStyle='#ffffff';g.fillRect(62,152,312,14)
    for(let k=0;k<4;k++){g.fillStyle='#7d1020';g.fillRect(150+k*38,86,26,34)}
    g.strokeStyle=ink;g.lineWidth=7;g.lineJoin='round'
    g.beginPath();g.moveTo(180,64);g.lineTo(212,42);g.lineTo(180,20);g.moveTo(150,18);g.lineTo(212,18);g.stroke()
    blob(g,80,174,9,'#fff6b0',ink,4)
    for(const [x,colours]of [[404,['#1583e0','#ffd23d']],[700,['#2fa84a','#ff7a3d']]]){
      g.fillStyle=ink;g.fillRect(x-26,184,310,14)
      for(const [k,colour]of colours.entries()){
        const u=x+k*140
        shape(g,[[u,72],[u+132,72],[u+132,184],[u,184]],colour,ink,8)
        g.strokeStyle=ink;g.globalAlpha=.4;g.lineWidth=5
        for(let v=20;v<130;v+=19){g.beginPath();g.moveTo(u+v,82);g.lineTo(u+v,174);g.stroke()}
        g.globalAlpha=1
      }
    }
    for(const x of [112,162,274,324,430,472,626,668,726,768,922,964])blob(g,x,205,17,'#8b95a7',ink,6)
  },
  signals(g,r,ink){
    const sky=g.createLinearGradient(0,10,0,246)
    sky.addColorStop(0,'#3b1fa8');sky.addColorStop(.6,'#ff6f91');sky.addColorStop(1,'#ffc53d')
    shape(g,[[20,236],[44,20],[984,26],[1004,236]],sky,ink,9)
    blob(g,512,150,62,'#fff07a')
    // The rails run towards the setting sun.
    g.strokeStyle=ink;g.lineWidth=9
    for(let k=0;k<6;k++){const y=166+k*k*2.7,w=22+k*k*7;g.beginPath();g.moveTo(512-w*1.3,y);g.lineTo(512+w*1.3,y);g.stroke()}
    for(const d of [-1,1])for(const [colour,width]of [[ink,15],['#eef4fb',6]]){
      g.strokeStyle=colour;g.lineWidth=width;g.beginPath();g.moveTo(512+d*10,150);g.lineTo(512+d*200,240);g.stroke()
    }
    for(const [i,x]of [116,262,762,908].entries()){
      g.fillStyle=ink;g.fillRect(x-7,100,14,136)
      shape(g,[[x-36,40],[x-24,26],[x+24,26],[x+36,40],[x+36,144],[x+24,158],[x-24,158],[x-36,144]],'#232a45',ink,8)
      for(const [k,colour]of ['#ff2d3f','#ffd000','#35e07a'].entries()){
        const lit=k===[0,2,1,2][i]
        if(lit){g.globalAlpha=.4;blob(g,x,54+k*38,28,colour);g.globalAlpha=1}
        blob(g,x,54+k*38,15,lit?colour:'#4a5272',ink,4)
        if(lit)blob(g,x-5,49+k*38,4,'#ffffff')
      }
    }
  },
  waves(g,r,ink){
    for(const [i,colour]of ['#c9f4ff','#4fd0f5','#1f8fe0','#2447c4'].entries()){
      const y=62+i*44,points=[[22,236],[22,y]]
      for(let k=0;k<6;k++){const x=22+k*163;points.push([x+40,y-62,x+110,y-50,x+122,y],[x+130,y+16,x+150,y+12,x+163,y])}
      points.push([1000,236])
      shape(g,points,colour,ink,8)
    }
    // A paper boat in the yellow and red of the trams.
    shape(g,[[430,112],[596,112],[560,164],[466,164]],'#ffd21f',ink,8)
    shape(g,[[513,28],[572,108],[454,108]],'#e4002c',ink,8)
  }
}

// Draw one piece in short steps. The canvas is kept in main memory, where
// reading a pixel finishes the drawing of each step before the next frame.
function* paint(site,i,g){
  const {seed,ink,pieces}=sheets[site],r=random(seed+i*101),[name,colours]=pieces[i]
  // Leave a clear margin, so that the edges stay clean in the mipmaps.
  g.beginPath();g.rect(6,6,W-12,H-12);g.clip()
  if(colours)for(const _ of lettering(g,r,name,colours,ink,i)){g.getImageData(0,0,1,1);yield}
  else motifs[name](g,r,ink)
  if(wear(site,i)>.68)tag(g,r,i%4<2?'76':'0721')
  g.getImageData(0,0,1,1)
}

// Spread the pieces over all walls, starting at the portals. Each run holds
// rows two metres apart with the rail and wall top. They match the corners
// of the wall, so the paint follows its bends and gradient.
export function layout(site,runs){
  const r=random(sheets[site].seed+5),count=outside
  const next=runs.map((_,i)=>2+i%2*2),placed=[]
  for(let open=true;open&&placed.length<count;){
    open=false
    for(const [i,{rows}]of runs.entries()){
      if(placed.length===count)break
      // The last row can be closer than the others.
      for(let from=next[i];from+4<rows.length-1;from++){
        let segments=6,room
        for(;segments>=3;segments--){
          if(from+segments>=rows.length-1)continue
          room=Math.min(...rows.slice(from,from+segments+1).map(q=>q.top-q.rail))-1.05
          if(room>=segments*step/4)break
        }
        if(segments<3)continue
        placed.push({run:i,from,segments,height:segments*step/4,foot:.85+r()*Math.min(.35,room-segments*step/4)})
        next[i]=from+segments+3+Math.floor(r()*4)
        open=true
        break
      }
    }
  }
  return placed
}

// Two pieces on either side of the bore, above the handrail. Its walls have
// one row for each frame of the lining, about three metres apart.
function inside(tube,runs){
  const start=tube.frames[0],grade=tunnelGrade(tube),count=tube.frames.length-1
  const segments=Math.round(10.5*count/tube.length),length=segments*tube.length/count
  const height=Math.min(length/4,tube.spring-1.35-.3),places=[]
  for(const side of [-1,1]){
    const x=side*(tube.half-.025)
    runs.push({mirrored:side>0,rows:tube.frames.map(f=>({
      x:f.x-start.x+x*f.c,z:f.z-start.z+x*f.b,rail:grade(f.s,x)-grade(0)}))})
    // Offset the two sides by one row, so that they do not mirror each other.
    const spare=count-2*segments,gap=Math.floor(spare/3)
    for(const from of [gap,count-segments-gap])
      places.push({run:runs.length-1,from:Math.min(count-segments,from+(side>0?1:0)),segments,height,foot:1.35})
  }
  // Use both walls and both ends first, in case a sheet has fewer pieces.
  return [0,3,1,2].map(i=>places[i])
}

export function graffiti(root,tube,ramps,mat){
  const site=tube.underpass
  if(!sheets[site]||!mat.mural||typeof document==='undefined')return
  const runs=[...ramps],pieces=layout(site,ramps)
  pieces.length=outside
  const works=[]
  for(const [index,piece]of [...pieces,...inside(tube,runs)].entries())
    if(piece&&index<sheets[site].pieces.length)works.push({...piece,...runs[piece.run],site,index})
  spray(root,works,mat)
}

// Hang all pieces on their walls. Each names its sheet and index, the rows of
// the wall with the first one and the number of segments, height and foot.
export function spray(root,works,mat){
  if(!mat.mural||typeof document==='undefined')return
  const group=new Group(),queue=[]
  group.name='Graffiti'
  for(const {site,index,rows,mirrored,from,segments,height,foot}of works){
    const b=new Batch(),uv=[]
    const point=(k,y)=>{
      const q=rows[from+k]
      uv.push(mirrored?1-k/segments:k/segments,y)
      return [q.x,q.rail+foot+y*height,q.z]
    }
    // The material reads the wear of a piece from the vertex colour.
    const age=[wear(site,index),0,0]
    for(let k=0;k<segments;k++)b.quad(point(k,0),point(k+1,0),point(k+1,1),point(k,1),age,S.cast)
    const image=document.createElement('canvas')
    image.width=W;image.height=H
    const map=new CanvasTexture(image)
    map.colorSpace=NoColorSpace
    map.premultiplyAlpha=true
    map.anisotropy=4
    const mesh=b.mesh(mat.mural(map),group)
    mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    // Upload only after painting, including in the station preparation queue.
    map.userData.painting=true
    // The material can outlive the tunnel, see shader-warmup.js.
    mesh.geometry.addEventListener('dispose',()=>map.dispose())
    mesh.visible=false
    queue.push({mesh,site,index,image})
  }
  root.add(group)
  // Separate textures also spread the uploads. Each piece shows once it is dry.
  function* work(){
    for(const {mesh,site,index,image}of queue){
      yield* paint(site,index,image.getContext('2d',{willReadFrequently:true}))
      const map=mesh.material.uniforms?.uMural?.value
      if(map){delete map.userData.painting;map.needsUpdate=true}
      mesh.visible=true
      yield
    }
  }
  const steps=work()
  // Paint one step. True once everything is finished.
  root.userData.paint=()=>steps.next().done
}

// Paint over many frames while the train is still far away.
export function decorate(group,budget){
  const {paint}=group.userData,end=performance.now()+budget
  if(!paint)return
  do if(paint()){delete group.userData.paint;return}
  while(performance.now()<end)
}

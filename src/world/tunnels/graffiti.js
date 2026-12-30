import { Float32BufferAttribute,NoColorSpace } from 'three'
import { Batch,S,canvas,random } from '../../rendering/geometry.js'
import { tunnelGrade } from './line-tunnels-grade.js'

// Invented pieces in the tram underpasses. Every site has a sheet of its own
// with eight pieces for the ramp walls and up to four for the bore, each four
// times as wide as it is high.
const W=1024,H=256,columns=2,lines=6,step=2,outside=8
export const sheets={
  // Oststadt: Schloss Gottesaue, the clubs and studios in the old
  // Schlachthof, the university, and the tram depot on Tullastraße.
  Weinweg:{seed:417,ink:'#1c1b3a',
    pieces:[['Karlsruhe',['#ffe14a','#ff7a2f','#e4002c']],['trams'],['GOTTESAUE',['#ffe3f1','#ff6fa8','#8e2f8f']],['palace'],
      ['OSTSTADT',['#ffb02e','#ff5a36','#c2185b']],['houses'],['SCHLACHTHOF',['#d9ff5b','#22c58b','#0a6c8f']],['music'],
      ['TULLA',['#bff4ff','#2ea8ff','#2440c8']],['bikes'],['CAMPUS',['#d2ffb8','#1fc7a0','#14746f']],['science']]},
  // Nordweststadt: a night flight through space.
  'Franz-Lust-Straße':{seed:932,ink:'#0c1a3f',
    pieces:[['NORDWEST',['#7dfcff','#22a7ff','#5b36f2']],['rocket'],['KOSMOS',['#fff36b','#ff9d2e','#ff3d5a']],['planets'],
      ['FRANZ',['#b6ff6b','#1fd1a5','#1277d8']],['robot'],['Nordstadt',['#ffc1e3','#ff4fa3','#8e2bff']],['stars'],
      ['GALAXIE',['#f6a6ff','#8f5bff','#1b9cfc']],['ufos'],['astronauts']]},
  // Eggenstein: the Rhine meadows with their birds and flowers.
  'Linkenheimer Landstraße':{seed:271,ink:'#0d3b3f',
    pieces:[['Eggenstein',['#fff07a','#ffb300','#ff5b2e']],['fish'],['NEUREUT',['#a4ffde','#13c2b3','#1565c0']],['sunflowers'],
      ['RHEIN',['#c9f4ff','#35b6ff','#2541c9']],['heron'],['HARDT',['#e4ff70','#58c93b','#0d7d4f']],['waves'],
      ['EGG-LEO',['#f1ff8a','#7ed957','#00a676']],['dragonflies']]}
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

function lettering(g,r,text,[light,middle,dark],ink){
  cloud(g,r,[dark,middle,light],ink)
  drips(g,r,middle)
  const size=196,font=`900 ${size}px Inter, "Arial Black", sans-serif`
  g.font=font;g.textAlign='center';g.textBaseline='alphabetic';g.lineJoin='round'
  const letters=[...text],widths=letters.map(c=>g.measureText(c).width*.9)
  const total=widths.reduce((a,b)=>a+b),fit=Math.min(1.25,850/total)
  // Letters such as g need room below the line, umlauts above it.
  const deep=/[gjpqy]/.test(text),line=deep?174:200,tall=deep||/[ÄÖÜ]/.test(text)?.84:1
  let x=W/2-total*fit/2
  const poses=letters.map((c,i)=>{
    const p={c,x:x+widths[i]*fit/2,y:line+(i%2?7:-7),turn:(r()-.5)*.2,stretch:(.98+r()*.12)*tall}
    x+=widths[i]*fit
    return p
  })
  const each=draw=>{
    for(const p of poses){
      g.save();g.translate(p.x,p.y);g.rotate(p.turn);g.scale(fit,p.stretch)
      draw(p.c);g.restore()
    }
  }
  // Block shadow, thick outline, colour fade and highlights.
  for(let d=14;d>=0;d-=2)each(c=>{
    g.lineWidth=22;g.strokeStyle=ink;g.strokeText(c,-d*.8,d)
  })
  each(c=>{g.lineWidth=13;g.strokeStyle='#fffdf2';g.strokeText(c,0,0)})
  each(c=>{
    const fade=g.createLinearGradient(0,-145,0,0)
    fade.addColorStop(.05,light);fade.addColorStop(.5,middle);fade.addColorStop(1,dark)
    // Glyph contours overlap, so the outline has to go beneath the fill.
    g.lineWidth=5;g.strokeStyle=ink;g.fillStyle=fade
    g.strokeText(c,0,0);g.fillText(c,0,0)
  })
  for(const p of poses)star(g,p.x-24*fit+r()*20,p.y-122*tall+r()*22,9+r()*8,'#ffffff')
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
  rocket(g,r,ink){
    cloud(g,r,['#2b1f8f','#6d3df5','#21c7ff'],ink)
    for(let i=0;i<14;i++)star(g,90+r()*840,35+r()*180,8+r()*13,i%2?'#fff36b':'#ffffff')
    shape(g,[[400,92],[300,80,230,60,90,128],[230,196,300,176,400,164]],'#ff7a1f',ink,8)
    shape(g,[[400,106],[320,104,280,104,200,128],[280,152,320,152,400,150]],'#ffe64a')
    shape(g,[[470,80],[400,22],[540,62]],'#ff3466',ink,8)
    shape(g,[[470,176],[400,234],[540,194]],'#ff3466',ink,8)
    shape(g,[[395,78],[560,40,720,50,850,128],[720,206,560,216,395,178]],'#f7fbff',ink,9)
    shape(g,[[728,66],[780,80,820,104,850,128],[820,152,780,176,728,190]],'#ff3466',ink,8)
    blob(g,630,128,38,'#35d0ff',ink,9);blob(g,520,128,24,'#ffd23d',ink,8)
    blob(g,618,115,10,'#ffffff')
  },
  planets(g,r,ink){
    cloud(g,r,['#101b57','#3f5bff','#a03cff'],ink)
    for(const [i,[x,y,d,c]]of [[165,128,72,'#ff8f3a'],[385,112,48,'#37e0b4'],[600,134,80,'#ff4fa3'],[838,122,64,'#ffd93b']].entries()){
      blob(g,x,y,d,c,ink,9)
      g.save();g.beginPath();g.arc(x,y,d-5,0,Math.PI*2);g.clip()
      g.globalAlpha=.4
      for(let k=-2;k<3;k++){g.fillStyle=k%2?'#ffffff':'#5a1fb0';g.fillRect(x-d,y+k*d*.4,2*d,d*.17)}
      g.restore()
      if(i%2)continue
      for(const [colour,width]of [[ink,22],['#8ff7ff',11]]){
        g.strokeStyle=colour;g.lineWidth=width
        g.beginPath();g.ellipse(x,y,d*1.45,d*.33,-.25,-.35,Math.PI+.35);g.stroke()
      }
    }
  },
  robot(g,r,ink){
    cloud(g,r,['#ffdf3d','#ff9d2e','#fff7ae'],ink)
    for(const [i,x]of [190,512,834].entries()){
      const fill=['#29c5f6','#ff4f7b','#7a5cff'][i]
      g.lineWidth=9;g.strokeStyle=ink
      g.beginPath();g.moveTo(x,60);g.lineTo(x,30);g.stroke()
      blob(g,x,26,12,'#ff3d3d',ink,6)
      for(const d of [-1,1])blob(g,x+d*104,132,20,'#c9d6e2',ink,8)
      shape(g,[[x-92,60],[x+92,60],[x+100,212],[x-100,212]],fill,ink,10)
      eyes(g,x,112,28,ink)
      g.fillStyle='#ffffff';g.fillRect(x-56,162,112,28);g.lineWidth=6;g.strokeRect(x-56,162,112,28)
      for(let k=1;k<5;k++){g.beginPath();g.moveTo(x-56+k*22.4,162);g.lineTo(x-56+k*22.4,190);g.stroke()}
    }
  },
  stars(g,r,ink){
    const rainbow=['#ff3d5a','#ff9d2e','#fff04a','#3ddc84','#2ea8ff','#8a4dff']
    for(const [i,colour]of [ink,...rainbow,ink].entries()){
      g.strokeStyle=colour;g.lineWidth=i===0||i===7?9:22;g.lineCap='butt'
      g.beginPath();g.moveTo(30,75+i*19);g.bezierCurveTo(300,-40+i*19,560,215+i*19,850,45+i*19);g.stroke()
    }
    star(g,880,118,112,'#ffe93b',ink,5,.48)
    eyes(g,880,118,19,ink)
    for(let i=0;i<9;i++)star(g,70+i*88,i%2?215:38,15+r()*14,i%3?'#ffffff':'#7dfcff',ink,5,.45)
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
  ufos(g,r,ink){
    cloud(g,r,['#1a1147','#5a35d6','#16c2a3'],ink)
    for(let i=0;i<14;i++)star(g,90+r()*840,35+r()*180,6+r()*10,'#fff7b0')
    for(const [i,x]of [190,512,834].entries()){
      const y=i%2?92:108
      g.globalAlpha=.55
      shape(g,[[x-50,y+16],[x+50,y+16],[x+92,238],[x-92,238]],'#c6ff5e')
      g.globalAlpha=1
      blob(g,x,y-16,48,'#9ff3ff',ink,8)
      blob(g,x,y-20,25,'#6fdc4c',ink,6);eyes(g,x,y-24,9,ink)
      g.beginPath();g.ellipse(x,y+16,118,32,0,0,Math.PI*2)
      g.fillStyle=['#ff4fa3','#ffb52e','#8f5bff'][i];g.fill();g.lineWidth=9;g.strokeStyle=ink;g.stroke()
      for(let k=-2;k<3;k++)blob(g,x+k*40,y+18-Math.abs(k)*3,9,'#fff36b',ink,4)
    }
  },
  astronauts(g,r,ink){
    cloud(g,r,['#ff5d8f','#ffb3c9','#8f2bff'],ink)
    for(const [i,x]of [190,512,834].entries()){
      g.save();g.translate(x,128);g.rotate([-.3,.12,.35][i]);g.lineCap='round'
      for(const [colour,width]of [[ink,42],['#f4f8ff',27]]){
        g.strokeStyle=colour;g.lineWidth=width
        for(const [a,b,c,d]of [[-34,30,-86,4],[34,30,84,-16],[-18,66,-34,92],[18,66,38,90]]){
          g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()
        }
      }
      shape(g,[[-40,10],[40,10],[36,74],[-36,74]],'#f4f8ff',ink,8)
      g.fillStyle=['#ffd000','#2ec4ff','#7ed957'][i];g.fillRect(-20,34,40,22)
      blob(g,0,-38,56,'#f4f8ff',ink,8)
      g.beginPath();g.ellipse(0,-36,41,31,0,0,Math.PI*2)
      g.fillStyle='#1c2f86';g.fill();g.lineWidth=6;g.strokeStyle=ink;g.stroke()
      star(g,16,-47,12,'#ffffff')
      g.restore()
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

function sheet(site){
  const {seed,ink,pieces}=sheets[site],r=random(seed)
  const map=canvas(W*columns,H*lines,g=>{
    for(const [i,[name,colours]]of pieces.entries()){
      g.save()
      g.translate(i%columns*W,Math.floor(i/columns)*H)
      // Leave a clear margin between neighbouring pieces in the mipmaps.
      g.beginPath();g.rect(6,6,W-12,H-12);g.clip()
      if(colours)lettering(g,r,name,colours,ink)
      else motifs[name](g,r,ink)
      g.restore()
    }
  })
  map.colorSpace=NoColorSpace
  map.premultiplyAlpha=true
  return map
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
  const b=new Batch(),uv=[],runs=[...ramps],pieces=layout(site,ramps)
  pieces.length=outside
  for(const [index,piece]of [...pieces,...inside(tube,runs)].entries()){
    if(!piece||index>=sheets[site].pieces.length)continue
    const {run,from,segments,height,foot}=piece
    const {rows,mirrored}=runs[run]
    const column=index%columns,line=Math.floor(index/columns)
    const point=(k,y)=>{
      const q=rows[from+k],t=mirrored?1-k/segments:k/segments
      uv.push((column+t)/columns,1-(line+1-y)/lines)
      return [q.x,q.rail+foot+y*height,q.z]
    }
    for(let k=0;k<segments;k++)b.quad(point(k,0),point(k+1,0),point(k+1,1),point(k,1),0xffffff,S.cast)
  }
  if(!b.p.length)return
  const mesh=b.mesh(mat.mural(sheet(site)),root)
  mesh.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  mesh.name='Graffiti'
  return mesh
}

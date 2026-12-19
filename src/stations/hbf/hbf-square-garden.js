import { S, random, tint } from '../../rendering/geometry.js'
import { arch, brass, face, iron, ironwork, limestone, plant, plazaY, putty, shadow, spraySurface, trim, urn } from './hbf-square-parts.js'

// Stadtgarten's south entrance. OSM way 89970074 is the colonnade, not
// the line of turnstiles. The kiosks are 20–26 metres inside the garden.
const left=-28.85,right=26.87,centre=(left+right)/2,bay=(right-left)/17
const grid=i=>left+bay*i

function lettering({art}){
  // Continuous strokes give the blue cursive sign its silhouette even on
  // platforms without a built-in brush script font.
  art.tile('Stadtgarten Zoo',1024,176,p=>{
    p.scale(1.54,1.54)
    p.translate(9,3)
    const letters={
      S:[61,'M47 36 C73 17 61 2 41 8 C18 15 13 32 28 40 C40 46 62 47 50 65 C40 81 8 83 7 70 C6 59 20 52 24 61 M10 86 Q31 72 48 19'],
      t:[26,'M22 18 L4 67 Q-1 86 25 61 M4 36 L30 36'],
      a:[38,'M28 46 C12 26 -6 68 5 75 Q15 79 30 43 L21 69 Q18 85 40 60'],
      d:[41,'M28 46 C13 28 -6 68 5 75 Q15 79 29 44 L42 7 L22 70 Q20 85 42 60'],
      g:[38,'M27 45 C12 28 -7 67 5 75 Q14 80 30 41 L14 88 C1 123 -19 96 7 83 Q32 73 42 59'],
      r:[29,'M-2 68 Q12 47 12 39 C10 33 4 41 10 45 Q14 49 24 42 Q-1 91 33 60'],
      e:[30,'M2 62 C25 60 31 35 17 41 C4 45 -6 74 7 76 Q19 78 35 59'],
      n:[42,'M-1 65 L11 43 L2 74 C22 37 37 28 26 58 Q13 90 44 59'],
      Z:[69,'M4 33 Q6 8 35 12 Q61 18 67 5 L20 61 C-8 92 -10 69 14 67 C33 65 45 90 62 57 M20 44 L53 38 M35 58 C54 69 31 101 17 102 Q3 102 19 82'],
      o:[36,'M26 44 C5 32 -9 76 8 76 C23 76 36 39 25 42 Q15 58 38 53']
    }
    const paths=[]
    let cursor=0
    for(const ch of 'Stadtgarten Zoo'){
      if(ch===' '){cursor+=30;continue}
      const [step,stroke]=letters[ch]
      paths.push([cursor,new Path2D(stroke)])
      cursor+=step
    }
    p.scale(636/cursor,1)
    p.lineCap='round';p.lineJoin='round'
    for(const [color,width,x,y] of [['#685843',12,4,4],['#f5faff',11,0,0],['#2062b9',6,0,0],['#68baff',1.8,-1,-1]]){
      p.lineWidth=width;p.strokeStyle=color
      for(const [offset,path] of paths){
        p.save();p.translate(offset+x,y);p.stroke(path);p.restore()
      }
    }
  })
  art.panel('Stadtgarten Zoo',centre,5.27,1.28,5.9,1.05,S.bright)
}

function ionicColumn(b,x,z){
  const at=y=>[x,y,z]
  b.box(x,.085,z,.68,.42,.68,putty)
  b.bar(at(.27),at(.37),.31,trim,S.matte,12,.285)
  b.bar(at(.37),at(4.53),.274,limestone,S.matte,14,.241)
  b.bar(at(4.50),at(4.61),.26,putty,S.matte,12,.335)
  b.box(x,4.745,z,.72,.24,.63,trim)
  for(const s of [-1,1]){
    const u=x+s*.271
    for(const [d,nd,r,c] of [[-.27,.34,.143,trim],[.34,.353,.1,putty],[.353,.374,.065,trim]]){
      b.bar([u,4.68,z+d],[u,4.68,z+nd],r,c,S.matte,10)
    }
  }
  b.box(x,4.89,z,.826,.105,.76,limestone)
}

// Four weathered stone reliefs flank the pair of round arches. Each figure
// projects from a narrow backplate, with a different pose and leaf sprays.
function relief(b,x,side,index){
  const c=[1.29,1.14,.924],deep=[1.05,.912,.748]
  const p=(u,h,d=1.28)=>[x+side*u,h,d]
  const limb=(a,e,r,R)=>b.bar(p(...a),p(...e),r,c,S.matte,7,R)
  for(const s of [-1,1]){
    const k=s===1&&index%2
    const knee=[s*.134,k?3.83:3.77,k?1.445:1.302],ankle=[s*.15-(k?.115:0),3.491]
    const lifted=index===10||(index===11&&s>0),folded=index===6||(index===7&&s>0)
    const elbow=[s*.244,lifted?4.619:4.338,lifted?1.438:1.369]
    const hand=lifted?[s*.132,4.938,1.494]:folded?[s*.077,index===7?4.433:4.177,1.464]:[s*.229,4.075,1.35]
    limb([.093*s,4.081],knee,.111,.077)
    limb(knee,ankle,.084,.057)
    b.sphere(...p(...knee),.084,.093,.083,c,0,6)
    b.sphere(...p(ankle[0],3.49,1.322),.083,.062,.107,c,0,6)
    limb([.143*s,4.59],elbow,.092,.065)
    limb(elbow,hand,.067,.052)
    b.sphere(...p(...hand),.057,.082,.061,c,0,5)
    b.sphere(...p(s*.161,4.568,1.29),.088,.099,.094,c,0,6)
    for(let i=0;i<5;i++){
      const u=(.24+.022*Math.sin(i+index))*s
      b.sphere(...p(u,5.43-i*.135,1.146),.093,.103,.071,i%2?putty:trim,0,5)
    }
  }
  const ring=(y,w,d)=>Array.from({length:8},(_,j)=>{
    const a=j*Math.PI/4
    return p(w*Math.cos(a),y,1.275+d*Math.sin(a))
  })
  b.loft([ring(3.993,.172,.143),ring(4.095,.203,.171),ring(4.262,.159,.125),
    ring(4.504,.213,.155),ring(4.622,.19,.139),ring(4.71,.075,.078)],c)
  b.sphere(...p(0,4.88),.17,.216,.166,c,0,8)
  b.sphere(...p(.013,5.014,1.245),.187,.142,.177,deep,0,7)
  b.sphere(...p(.022,4.865,1.436),.027,.049,.037,c,0,5)
  for(const s of [-1,1]){
    b.bar(p(.02+s*.022,4.925,1.438),p(.02+s*.089,4.916,1.411),.013,deep,S.matte,5)
    b.sphere(...p(s*.156,4.867,1.264),.03,.053,.041,c,0,5)
  }
  b.bar(p(-.024,4.796,1.421),p(.058,4.797,1.426),.009,deep,S.matte,4)
  for(let i=0;i<5;i++){
    const u=(i-2)*.078
    b.sphere(...p(u,5.051-Math.abs(u)*.396,1.354),.062,.07,.07,deep,0,6)
    b.sphere(...p(u,5.382-Math.abs(u)*.56,1.169),.081,.144,.085,trim,0,6)
  }
}

function arcade({b,art,detail}){
  const start=grid(6),end=grid(11)
  // Egg-and-dart band under the projecting lip of the stone cornice.
  art.tile('frieze',384,36,(p,w,h)=>{
    p.fillStyle='#775539';p.fillRect(0,0,w,h)
    for(let x=12;x<w;x+=24){
      p.strokeStyle='#c9a175';p.lineWidth=3
      p.beginPath();p.ellipse(x,14,10,16,0,0,2*Math.PI);p.stroke()
      p.fillStyle='#e6d1ab';p.beginPath();p.ellipse(x,10,6,12,0,0,2*Math.PI);p.fill()
    }
  })
  b.box(centre,5.64,-1.34,right-left,.73,4.54,limestone)
  b.box(centre,5.095,-1.3,right-left,.39,4.42,putty)
  b.box(centre,5.379,.747,right-left,.958,.564,limestone)
  b.box(centre,5.909,.847,right-left,.144,.64,trim)
  b.box(centre,6.019,-1.375,right-left,.134,4.65,shadow)
  b.box(centre,6.078,.778,right-left,.109,.558,trim)
  b.box(centre,6.243,.567,end-start+.43,.406,1.14,limestone)
  b.box(centre,6.484,.584,end-start+.64,.118,1.31,trim)
  b.box(centre,5.87,1.086,end-start+.64,.094,.264,putty)
  for(let i=0;i<=17;i++){
    const x=grid(i),round=i===8||i===9
    const decorated=i===6||i===7||i===10||i===11
    for(const z of [.63,-3.18]){
      if(round){
        ionicColumn(b,x,z)
        continue
      }
      const w=decorated?.812:.56
      b.box(x,2.45,z,w,5.01,.71,limestone)
      b.box(x,.23,z,w+.084,.714,.79,putty)
      const h=decorated?3.18:4.775
      b.box(x,h,z,w+.115,.127,.845,trim)
      b.box(x,h-.105,z,w+.064,.082,.775,putty)
      if(z>0){
        for(let j=1;j<=4;j++)face(b,x,.55+j*.62,1.001,w,.014,putty)
      }
    }
    if(decorated){
      b.box(x,4.46,1.052,.66,2.327,.16,putty)
      b.box(x,5.68,1.123,.786,.119,.342,trim)
      b.box(x,3.285,1.115,.755,.157,.41,shadow)
      b.box(x,3.406,1.143,.69,.096,.372,limestone)
      b.box(x,6.32,.642,.8,.41,1.11,trim)
      if(i===7||i===10)urn(b,x,6.52,.62,.75)
    }
    if(i===6||i===10)for(const z of [1.01,-2.81])
      arch(b,x+bay/2,z,(bay-.812)/2,3.155,4.926,.739,limestone)
    if(i===17)continue
    b.box(x,4.846,-1.299,.313,.189,3.18,putty)
    art.panel('frieze',x+bay/2,5.757,1.047,bay,.123,S.matte,[1.32,1.16,.975])
    if(i%2!==0){
      b.bar([x+bay/2,4.52,-1.31],[x+bay/2,4.95,-1.31],.024,iron,S.steel,5)
      b.sphere(x+bay/2,4.44,-1.31,.155,.174,.155,0xffedc7,S.light,8)
    }
    if(i>=6&&i<11)continue
    const u=x+bay*.5
    ironwork(art,u,6.347,.67,bay,.48)
    b.box(u,6.563,.67,bay,.054,.062,iron,S.steel)
    b.box(u,6.17,.576,bay-.065,.166,.318,0x765034)
    for(const z of [.781,.401]){
      detail.stamp('hedge',[x,5.995,z],[x+bay,5.995,z],[x+bay,6.66,z],[x,6.66,z],0x758635,22)
      art.panel('geraniums',u,6.251,z+.053,bay+.02,.64)
    }
  }
  // Blue enamel plaques on the inside jamb, including the wall-mounted
  // 'Der Stadtgarten' tablet by the rear post (OSM 3547526577).
  for(const z of [.713,-3.27]){
    const x=grid(10)-.42
    b.box(x,2.141,z,.042,.218,.36,iron)
    b.box(x-.023,2.141,z,.028,.192,.339,0x214582)
    for(let i=0;i<5;i++)b.box(x-.04,2.196-i*.027,z,.004,.008,i===0?.182:.269,0xe3e2d9)
  }
}

// Two dark inlay stones run from each decorated pier to a small drain.
// Split the strips at the start of the ramp so they follow the pavement.
function paving({b}){
  const ramp=5.681
  for(const i of [6,7,10,11]){
    const x=grid(i)
    for(const d of [-.143,.143]){
      for(const [a,end] of [[-1.304,ramp],[ramp,7.764]]){
        const q=(s,z)=>[x+d+s*.063,.006,z]
        b.quad(q(-1,a),q(1,a),q(1,end),q(-1,end),0x6a6965,S.concrete)
      }
    }
    b.box(x,.002,7.91,.427,.022,.284,0x464445,S.steel)
    for(let j=-4;j<=4;j++)b.box(x+j*.045,.015,7.91,.022,.008,.221,0x262625)
  }
  // The mapped garden footway is nine centimetres below the forecourt.
  const l=left-.15,r=right+.15
  b.quad([l,-.086,-3.29],[r,-.086,-3.29],[r,.002,-1.31],[l,.002,-1.31],0xc6beb1,S.concrete)
}

function flowers({art,rand}){
  art.tile('geraniums',384,96,(p,w,h)=>{
    for(let i=0;i<340;i++){
      const x=rand()*w,y=27+rand()*39+7*Math.sin(x*.071)
      const flower=i>172
      p.fillStyle=flower?['#bc2617','#e83a19','#ff7254','#c43117','#ed5721'][i%5]:['#487024','#598c25','#97ae36'][i%3]
      p.beginPath()
      p.ellipse(x,y,flower?2+rand()*4:7,flower?3+rand()*4:9,rand()*3,0,Math.PI*2);p.fill()
    }
  })
}

function flags({b}){
  // Six roof sockets, OSM nodes 2790474562–72. The folded cloth is built
  // from narrow strips, including the colours on the reverse side.
  const layout=[
    [-18.98,[0x1848a4]],[-12.75,[0x272d32,0xc22322,0xffca30]],[-6.54,[0x272728,0xffce36]],
    [9.88,[0xffd12d,0xc51f24,0xffd12d]],[16.65,[0xe73131,0xffcf2e,0xe73131]],[23.44,[0x1944a3]]
  ]
  for(const [i,[x,bands]] of layout.entries()){
    b.bar([x,6.037,-.33],[x,10.05,-.33],.056,0xe0ded4,S.steel,8,.031)
    b.sphere(x,10.065,-.33,.052,.072,.052,brass,S.steel,6)
    const point=(u,v)=>[x-u*(1.22+.24*Math.cos(i*1.1)),
      9.765-v*2.345-u*.46+.138*Math.sin(6*u+i)*u,
      -.323+u*.44+.21*Math.sin(u*7+i+v*.73)*u]
    for(let k=0;k<bands.length;k++)for(let j=0;j<9;j++){
      const a=j/9,c=(j+1)/9,top=k/bands.length,bot=(k+1)/bands.length
      b.quad(point(a,top),point(c,top),point(c,bot),point(a,bot),bands[k])
    }
    if(bands.length===1)for(let k=0;k<12;k++){
      const a=k*Math.PI/6,[u,v,w]=point(.52+Math.cos(a)*.292,.47+Math.sin(a)*.166)
      b.sphere(u,v,w,.034,.036,.034,0xffcf44,S.matte,4)
    }
  }
}

// Mapped plane trees on the two sides of the ticket queue. Broad, layered
// crowns screen the distant city while keeping the view below them open.
function planeTree({b,detail,rand},x,z,h,w){
  const bark=0x8e815e
  const root=[x,-.116,z],fork=[x-.33,h*.29,z+.25]
  b.bar(root,fork,.27,bark,S.matte,8,.212)
  for(let i=0;i<8;i++){
    const a=2.4*i,u=Math.cos(a),v=Math.sin(a)
    const reach=(i<5?.31:.138)*w
    const px=x+u*reach,pz=z+v*reach
    const y=h*(.41+.035*i)
    const shade=tint([0x719451,0x709748,0x779546,0x628043][i%4],.85+rand()*.31)
    const branch=[x+u*reach*.51,h*.365,z+v*reach*.46]
    b.bar(fork,branch,.111,bark,S.matte,5,.078)
    b.bar(branch,[px,y,pz],.077,bark,S.matte,4,.038)
    for(let k=0;k<3;k++){
      const angle=a+.92*k,dx=Math.cos(angle)*w*.301,dz=Math.sin(angle)*w*.301
      const floor=y-h*.147,top=y+h*(.286+.047*rand())
      detail.stamp(k===1?'leaves':'oak',[px-dx,floor,pz-dz],[px+dx,floor,pz+dz],
        [px+dx,top,pz+dz],[px-dx,top,pz-dz],shade,22,k===2)
    }
  }
}

function ticketOffice({b,art,glass},x,z,width,sign){
  const dark=0x334a36,green=0x638934
  b.box(x,1.35,z-1.11,width,2.95,2.18,green)
  b.box(x,1.648,z-.026,width-.31,1.31,.16,dark)
  b.box(x,2.73,z-1.1,width+.7,.159,3.54,0xe8e5d7)
  b.box(x,3.075,z+.592,width+.7,.63,.162,dark)
  b.box(x,1.021,z+.22,width+.16,.094,.48,plasterColor)
  for(let j=0;j<3;j++){
    const u=x+(j-1)*(width-.38)/3
    face(b,u,1.66,z+.071,(width-.49)/3,1.116,0x273b40,S.window)
    face(glass,u,1.66,z+.099,(width-.49)/3,1.106,0x678187,S.glass)
    b.box(u,2.271,z+.13,(width-.75)/3,.034,.033,0xffe6bc,S.light)
  }
  art.label(sign,x,3.083,z+.698,width+.58,.616,'#77a233','#ffffff','bold 43px Arial')
  art.label('Herzlich willkommen!',x,.52,z+.051,width-.07,.693,'#497521','#f7f6d5','bold 30px Arial')
  for(const s of [-1,1])b.bar([x+s*width*.475,-.12,z+.293],[x+s*width*.475,2.66,z+.293],.046,plasterColor,S.steel,6)
}

const plasterColor=0xe7e6d9

// Wasserspiele Langbecken, Südeingang. The water and fence are already
// in the roads layer. The basin outline is OSM 104994536, with two offset
// lines of nozzles, nodes 6603774774–88 and 6603790985–1016.
function fountain({art,b}){
  const rim=[[12.71,-31.4],[11.12,-26.69],[10.68,-25.37],[-12.14,-24.83],
    [-13.56,-28.67],[-26.42,-28.56],[-27.85,-32.89],[11.85,-33.14]]
  const water=11.313-plazaY
  for(let i=0;i<rim.length;i++){
    const [x,z]=rim[i],[u,v]=rim[(i+1)%rim.length]
    b.bar([x,water+.034,z],[u,water+.034,v],.126,0xaaa493,S.concrete,4)
  }
  art.tile('spray',136,256,(p,w,h)=>{
    const rand=random(1967)
    p.lineCap='round'
    // Narrow streams under pressure. The water fans out as it falls.
    for(let i=0;i<52;i++){
      const end=(rand()-.5)*w,top=rand()**2*h*.73+12
      p.strokeStyle=i%3?'#98bed0ba':'#b0cfe4a9'
      p.lineWidth=rand()*2.4+.88
      p.beginPath()
      p.moveTo(w/2,h);p.quadraticCurveTo(w/2+end*.36,2*top-h,w/2+end,h);p.stroke()
    }
    for(let i=0;i<390;i++){
      const x=rand()-.5,r=.8+rand()*1.9
      p.fillStyle=i%4?'#d7f0ff':'#8baabc'
      p.beginPath();p.ellipse((.5+x)*w,rand()*h+x*x*290,r,r*1.52,0,0,Math.PI*2);p.fill()
    }
    for(let i=0;i<34;i++){
      p.strokeStyle=i%3?'#e7f6ff':'#c6e8ed'
      p.lineWidth=1.5+rand()*3
      p.beginPath()
      p.moveTo(w/2+(rand()-.5)*15,h);p.lineTo(w/2+(rand()-.5)*33,23+rand()*136);p.stroke()
    }
  })
  art.tile('foam',112,112,(p,w)=>{
    const rand=random(31),r=w/2
    for(let i=0;i<180;i++){
      const a=rand()*Math.PI*2,d=4+rand()**1.7*49
      p.strokeStyle=i%3?'#b4d5da':'#efffff'
      p.lineWidth=rand()*2.9+1
      p.beginPath();p.arc(r,r,d,a,a+.18*rand()+.04);p.stroke()
    }
  })
  const white=[1.39,1.44,1.49]
  for(const [n,x0,z0,x1,z1] of [[16,-24.28,-31.17,-12.83,-31.19],[27,-9.47,-28.97,10.14,-29.02]]){
    for(let i=0;i<n;i++){
      const t=i/(n-1),x=x0+(x1-x0)*t,z=z0+(z1-z0)*t
      const h=water+1.415+.21*Math.cos(2.06*i)+.102*Math.sin(5.9*i)
      b.bar([x,water-.012,z],[x,water+.061,z],.081,0x9ca5a5,S.steel,5,.048)
      const q=(u,v)=>[x+u*.36,water+.009,z+v*.36]
      art.stamp('foam',q(-1,-1),q(1,-1),q(1,1),q(-1,1),spraySurface,white)
      for(const a of [.216,1.787]){
        const dx=.365*Math.cos(a),dz=.365*Math.sin(a)
        art.stamp('spray',[x-dx,water,z-dz],[x+dx,water,z+dz],[x+dx,h,z+dz],[x-dx,h,z-dz],spraySurface,white)
      }
    }
  }
}

function courtyard(ctx){
  const {b,art,glass}=ctx
  // The small return to the east of the colonnade is a closed building.
  const x=22.09,w=9.51
  b.box(x,3.002,-6.59,w,6.244,6.459,limestone)
  b.box(x,5.98,-6.52,w+.13,.182,6.76,putty)
  for(const s of [-1,1]){
    const a=-6.58+3.46*s
    b.quad([x-w/2-.16,6.075,a],[x+w/2+.16,6.075,a],[x+w/2+.16,7.23,-6.58],[x-w/2-.16,7.23,-6.58],0x83533c)
    const u=x+s*w/2
    b.fan([[u,6.04,-10.03],[u,7.22,-6.58],[u,6.04,-3.12]],putty)
  }
  for(const dx of [-3.02,0,3.02]){
    const u=x+dx
    b.box(u,1.58,-3.35,2.82,3.28,.19,iron)
    face(b,u,1.62,-3.238,2.61,2.96,0x2d3934,S.window)
    face(glass,u,1.62,-3.193,2.61,2.96,0x62818d,S.glass)
    b.box(u,1.62,-3.155,.076,2.94,.087,plasterColor,S.steel)
    face(b,u,4.355,-3.313,2.36,.887,0x493d31)
    for(const k of [-1,0,1])face(b,u+k*.73,4.355,-3.288,.644,.743,0x40505a,S.window)
  }
  art.label('ZOO KARLSRUHE',x,3.456,-3.183,3.29,.452,'#506633','#f2eeda')
  // Reference positions of the two Kasse Süd kiosks and their lower canopy.
  ticketOffice(ctx,11.28,-20.4,2.78,'Kasse Süd')
  ticketOffice(ctx,21.92,-24.29,3.08,'Kasse Süd')
  b.box(21.86,3.43,-24.48,9.3,.208,9.42,0xd7d5ca)
  b.box(21.86,3.34,-19.766,9.38,.238,.126,0x598632)
  art.label('EINGANG SÜD',21.86,3.455,-19.682,3.19,.416,'#456423','#ffffec')
  for(const u of [17.36,26.35])b.bar([u,-.12,-20],[u,3.32,-20],.082,iron,S.steel,6)
  // The same mapped footways and railings show through both rows of columns.
  for(const u of [13.71,15.61,18.75,25.62]){
    for(const s of [-1,1])b.box(u+s*.494,.735,-23.46,.163,1.66,.443,0x68834c,S.paint)
    b.box(u,.655,-23.43,.884,.821,.056,0x91c578,S.glass)
    b.box(u+.494,1.557,-23.39,.104,.06,.122,0xb7e544,S.light)
  }
  for(const [u,v,h,crown] of [[-18.46,-12.88,16.9,14],[-1.59,-10.37,16.1,13.2],[12.43,-10.98,14,10.6],
    [18.82,5.7,11.5,7.7],[-31,-36,16.4,14],[1,-41,18,16.5],[36.2,-23.76,14,11.2],[19.9,-51,15,12]]){
    planeTree(ctx,u,v,h,crown)
  }
  fountain(ctx)
  for(const u of [-12.66,-10.98,5.82,16.06]){
    b.box(u,.182,-9.41,1.32,.594,.678,0x856545)
    for(const s of [-1,1])plant(ctx,u+s*.288,.469,-9.41,.917)
  }
}

export function buildGarden(ctx){
  flowers(ctx)
  arcade(ctx)
  paving(ctx)
  flags(ctx)
  lettering(ctx)
  courtyard(ctx)
}

export function buildGardenReliefs({b}){
  for(const i of [6,7,10,11])relief(b,grid(i),i<9?1:-1,i)
}

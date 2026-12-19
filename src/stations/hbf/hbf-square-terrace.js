import { S, tint } from '../../rendering/geometry.js'
import { face, iron, local, plant, plazaY, print } from './hbf-square-parts.js'

const wood=0x9b5638,chair=0x753a2c,steel=0x87908d

function foldingChair({b},x,z,side){
  const at=(u,y,v)=>[x+u,y,z+side*v]
  for(const s of [-1,1]){
    const u=s*.19
    b.bar(at(u,.002,-.215),at(u,.854,.262),.016,steel,S.steel,4)
    b.bar(at(u,.002,.2),at(u,.458,-.202),.016,steel,S.steel,4)
  }
  b.box(x,.45,z,.444,.046,.404,wood)
  b.box(x,.482,z,.425,.036,.396,side<0?0xb95b38:0x9a4632)
  for(const j of [0,1,2])b.box(x,.615+j*.105,z+side*(.161+j*.057),.48,.085,.029,chair)
}

function parasol({b,art},x,z,r){
  const black=0x413b31,linen=[1.36,1.20,.929]
  b.box(x,.049,z,.51,.092,.51,iron,S.steel)
  b.bar([x,.07,z],[x,2.973,z],.05,black,S.steel,7,.035)
  const p=(u,v)=>[x+u*r,2.721-.101*Math.max(Math.abs(u),Math.abs(v))-.051*Math.abs(u*v),z+v*r*.82]
  const rim=[p(-1,-1),p(0,-1),p(1,-1),p(1,0),p(1,1),p(0,1),p(-1,1),p(-1,0)]
  const centre=[x,3.012,z]
  for(let i=0;i<8;i++){
    const a=rim[i],d=rim[(i+1)%8]
    const below=([u,y,v])=>[u,y-.114,v]
    b.fan([centre,a,d],tint(linen,i%2?1:.946))
    b.quad(a,d,below(d),below(a),linen)
    b.bar([x,2.971,z],[a[0],a[1]-.035,a[2]],.012,black,S.steel,3)
    const q=d=>[x+(a[0]-x)*d,2.965+(a[1]-3.025)*d,z+(a[2]-z)*d]
    b.bar([x,2.01,z],q(.474),.016,black,S.steel,3)
  }
  b.bar([x,3.008,z],[x,3.093,z],.109,black,S.steel,6,.037)
  const edge=z+.82*r
  art.stamp('brewhouse',[x-.66,2.606,edge+.014],[x+.66,2.606,edge+.014],
    [x+.567,2.746,edge-.442],[x-.567,2.746,edge-.442])
}

function table(ctx,x,z,s){
  const {b}=ctx
  b.box(x,.043,z,.486,.061,.48,iron,S.steel)
  b.bar([x,.074,z],[x,.725,z],.045,iron,S.steel,5)
  b.box(x,.746,z,.808,.059,.71,wood)
  b.box(x-.126,.84,z,.073,.136,.083,0xc0ad89)
  b.box(x+.103,.828,z,.139,.103,.057,0xe5ca9d)
  foldingChair(ctx,x+s*.036,z-.544,-1)
  foldingChair(ctx,x-s*.066,z+.632,1)
}

function planter(ctx,x,z,barrel){
  const {b,detail}=ctx,c=0x986842
  if(barrel){
    const p=y=>[x,y,z]
    b.bar(p(-.003),p(.439),.245,c,S.matte,10,.297)
    b.bar(p(.438),p(.87),.297,c,S.matte,10,.25)
    for(const y of [.136,.352,.702,.845])b.bar(p(y),p(y+.032),y<.25||y>.7?.274:.301,iron,S.steel,10)
    b.bar(p(.871),p(.886),.222,0x443222,S.matte,10)
    return
  }
  b.box(x,.206,z,.947,.434,.481,c)
  b.box(x,.406,z,.999,.077,.512,0x754b36)
  b.box(x,.45,z,.894,.028,.42,0x392c1f)
  for(const s of [-1,1]){
    b.box(x+.362*s,.207,z+.243,.056,.42,.041,iron)
    plant(ctx,x+s*.24,.468,z,.58)
  }
  for(const s of [-1,1]){
    const p=(a,y)=>[x+a,y,z+a*s*.36]
    detail.stamp('leaves',p(-.655,.467),p(.655,.467),p(.655,1.371),p(-.655,1.371),0x81a84b,22)
  }
}

function terrace(ctx){
  const {b,art}=ctx
  art.tile('brewhouse',256,56,(p,w,h)=>{
    print(p,'ERSTE FRACHT',w/2,h*.49,w*.96,'bold 34px Georgia','#564a38')
  })
  for(let i=0;i<5;i++){
    const x=-40.59+4.255*i
    parasol(ctx,x,4.597,2.056)
    for(const s of [-1,1])table(ctx,x+s*.996,4.604+s*.086,s)
    planter(ctx,x+.219,6.693,false)
    if(i%2===0)planter(ctx,x-1.785,6.644,true)
  }
  // Folded menu board at the end of the terrace.
  for(const s of [-1,1])for(const v of [-1,1])
    b.bar([-21.52+.348*s,.01,5.5+v*.266],[-21.52+.348*s,1.179,5.5],.026,wood,S.matte,4)
  b.box(-21.52,.645,5.64,.627,.928,.055,iron)
  art.label('ERSTE FRACHT',-21.52,.958,5.678,.564,.118,'#282d2a','#fff2cd','bold 38px Georgia')
  for(let j=0;j<7;j++)face(b,-21.52,.793-j*.072,5.68,j%3===0?.261:.441,.016,0xdfd5b8)
}

function gardenGate({b,art,detail}){
  art.tile('biergarten',304,76,(p,w,h)=>{
    p.beginPath();p.moveTo(0,h);p.lineTo(w/2,0);p.lineTo(w,h);p.closePath()
    p.fillStyle='#efe7cd';p.fill()
    print(p,'ERSTE FRACHT',w/2,34,93,'bold 11px Georgia')
    print(p,'B I E R G A R T E N',w/2,59,201,'bold 23px Arial')
  })
  const x=-26.794,z=-4.565
  for(const s of [-1,1]){
    const u=x+1.172*s
    for(const k of [z,z-.549]){
      b.bar([u,0,k],[u,2.351,k],.034,iron,S.steel,5)
      b.bar([u,2.351,k],[x,2.942,k],.042,iron,S.steel,5)
      for(let i=0;i<4;i++){
        const h=.29+i*.563
        detail.stamp('leaves',[u-.254,h,k],[u+.254,h,k],[u+.264,h+.668,k],[u-.267,h+.668,k],0x819748,22)
      }
    }
    b.bar([u,2.351,z],[u,2.351,z-.549],.034,iron,S.steel,5)
    b.quad([u,2.348,z],[x,2.939,z],[x,2.939,z-.549],[u,2.348,z-.549],iron)
    detail.stamp('leaves',[u,2.345,z],[x,2.917,z],[x,3.213,z],[u,2.763,z],0x83a846,22)
  }
  b.bar([x-1.17,2.351,z],[x+1.17,2.351,z],.04,iron,S.steel,5)
  art.panel('biergarten',x,2.647,z+.025,2.336,.585,S.matte,[1.52,1.43,1.32])
}

// OSM 703201843. A separate garden terrace lies behind the arcade, below
// the plaza pavement. Keep the aisle at the two west doors unobstructed.
function beerGarden(ctx){
  const {b,detail}=ctx
  b.box(-18.446,-.03,-12.848,19.574,.06,17.114,0xa59380,S.concrete)
  gardenGate(ctx)
  for(const z of [-6.746,-16.73])for(let i=0;i<3;i++){
    const x=-22.278+4.681*i
    parasol(ctx,x,z,1.996)
    for(const s of [-1,1]){
      const u=x+s*.915
      b.box(u,.749,z,.754,.065,1.76,wood)
      for(const v of [-1,1]){
        b.box(u+.528*v,.443,z,.252,.066,1.77,wood)
        b.box(u,.37,z+v*.64,.075,.734,.107,iron)
        b.box(u,.215,z+v*.64,1.316,.105,.079,iron)
        for(const k of [-1,1])b.box(u+k*.511,.23,z+v*.64,.06,.47,.073,iron)
      }
    }
  }
  for(const z of [-6.489,-10.67,-15.41,-18.54])planter(ctx,-24.642,z,true)
  for(let i=0;i<7;i++){
    const x=-8.855,z=-4.46-i*2.39
    b.bar([x,0,z],[x,1.015,z],.034,iron,S.steel,5)
    b.bar([x,1,z],[x,1,z-2.39],.035,iron,S.steel,5)
    detail.stamp('hedge',[x,0,z],[x,0,z-2.41],[x,.925,z-2.41],[x,.925,z],0x80a151,22)
  }
}

function information(ctx){
  const {b,art}=ctx
  art.tile('information',192,304,(p,w,h)=>{
    p.fillStyle='#eee9d9';p.fillRect(0,0,w,h)
    p.fillStyle='#303c43';p.fillRect(0,0,w,29)
    print(p,'INFORMATION',w/2,15,w*.9,'bold 21px Arial','#fafaf6')
    p.fillStyle='#d5ccba';p.fillRect(5,35,182,193)
    p.fillStyle='#afc797';p.fillRect(5,35,182,24)
    p.strokeStyle='#fffaf1';p.lineWidth=2.1
    for(let i=0;i<13;i++){
      p.beginPath();p.moveTo(96,54);p.lineTo((i-3)*31,211);p.stroke()
    }
    for(let j=0;j<9;j++){
      p.beginPath();p.moveTo(5,76+j*14);p.lineTo(187,76+j*14);p.stroke()
    }
    p.fillStyle='#9cbc7f';p.fillRect(44,132,85,76)
    p.fillStyle='#73b2c4';p.beginPath();p.ellipse(73,165,10,26,.42,0,Math.PI*2);p.fill()
    p.lineWidth=4;p.strokeStyle='#ffedaf'
    p.beginPath();p.moveTo(95,58);p.lineTo(95,125);p.lineTo(131,128);p.lineTo(131,210);p.stroke()
    p.fillStyle='#755b4c';p.fillRect(68,53,56,7);p.fillRect(88,49,16,14)
    print(p,'Schloss',96,42,49,'bold 10px Arial')
    print(p,'Marktplatz',124,82,57,'bold 9px Arial')
    print(p,'Kriegsstraße',51,117,57,'9px Arial')
    print(p,'Zoo',91,157,48,'bold 12px Arial','#31582b')
    print(p,'Stadtgarten',87,181,64,'bold 10px Arial','#31582b')
    p.fillStyle='#b79c84';p.fillRect(17,211,158,17)
    print(p,'HAUPTBAHNHOF',95,220,149,'bold 12px Arial')
    p.fillStyle='#c73929';p.beginPath();p.arc(52,204,5,0,Math.PI*2);p.fill()
    print(p,'KARLSRUHE',96,248,161,'bold 18px Arial')
    print(p,'Bahnhofplatz',96,268,129,'bold 13px Arial','#53665b')
    print(p,'Zoologischer Stadtgarten  ·  Eingang Süd',96,287,171,'10px Arial')
  })
  local(ctx,-48.55,5.22,1.461,()=>{
    b.box(0,1.154,0,1.497,2.294,.282,0x3e4544,S.steel)
    for(const s of [-1,1])art.panel('information',0,1.18,.159*s,1.27*s,2.035,S.matte,[1.34,1.34,1.22])
  })
}

export function buildTerrace(ctx){
  terrace(ctx)
  local(ctx,0,0,0,()=>beerGarden(ctx),11.34-plazaY)
  information(ctx)
}

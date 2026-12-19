import { S,mix,tint } from '../rendering/geometry.js'
import { surface,sweep } from './passenger-surface.js'

const sides=[-1,1]
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const scale=(c,k)=>tint(c,Math.max(.32,k))

// Cloth layers follow the body instead of floating straight across it.
export function coatMesh(b,{k,w,coat,accent,seam,complexion,jacket,longCoat,seated,near}){
  const hem=longCoat?.663:seated?.853:.875
  const layers=[
    [hem,.008,.137,longCoat?.224:.208,.79],[hem+.013,.008,.144,longCoat?.229:.214,.96],
    [.966,.01,.133,.188,.89],[1.023,.014,.128,.179,.97],
    [1.051,.008,.132,.185,1],[1.071,.007,.123,.176,.92],
    [1.13,.002,.123,.183,.98],[1.207,-.004,.129,.19,1],
    [1.296,-.014,.141,.205,1],[1.35,-.008,.132,.207,1],
    [1.391,-.003,.114,.188,1],[1.427,-.006,.085,.133,.92],
    [1.458,-.009,.069,.086,.74],[1.461,-.017,.061,.055,.63]
  ]
  const cols=near?32:12
  const cloth=(j,a)=>{
    const [y,x,d,h,q]=layers[j]
    const side=Math.sin(a),front=-Math.cos(a),underarm=Math.pow(Math.abs(side),7)
    const crease=Math.sin(9*a+3*y+.09*k)*.0032+Math.cos(6*a-6*y)*.0042
      +Math.sin(a*4+j*.79)*Math.max(0,1-Math.abs(j-5)*.23)*.006
    const radius=1+(j<10?crease:crease*.45)*6
    const along=(j===3||j===5?.016:.005)*Math.sin(a*2.7+j*.44)
    const shadow=.159*underarm+(j<4&&seated?.111:0)+.042*Math.max(0,side)
    const shade=q*(1-shadow+5.73*crease+.043*Math.sin(13*a))
    return [x-d*front*radius,y+along,h*w*side*radius,scale(coat,shade)]
  }
  surface(b,layers.length,cols,(j,i,a)=>cloth(j,a))
  if(longCoat)b.fan(Array.from({length:cols},(_,i)=>cloth(0,i*Math.PI*2/cols).slice(0,3)),seam)
  // Cross-grain bands are interpolated between the same rows as the
  // garment, so the stitching wraps the shoulders and follows each fold.
  const bandAt=(row,spec)=>{
    surface(b,spec.length,cols,(j,i,a)=>{
      const [t,d,c]=spec[j]
      const [u,h,v]=lerp(cloth(row,a).slice(0,3),cloth(row+1,a),t)
      return [u+d*Math.cos(a),h,v+d*Math.sin(a),c]
    })
  }
  if(longCoat){
    bandAt(3,[[.09,.003,seam],[.18,.007,tint(coat,1.12)],[.93,.008,tint(coat,.85)]])
    surface(b,4,3,(j,i)=>{
      const [x,y,z]=cloth(j,0)
      return [x+.004,y,z+(i-1)*.008,i===0?seam:tint(coat,1.057)]
    },false)
    for(const d of sides){
      const [u,h,v]=cloth(3,d*Math.PI*2/cols)
      b.box(u+.006,h+.012,v,.015,.048,.02,tint(coat,.74))
    }
  }else if(!jacket&&k!==6){
    const trim=k===0?0xc1b8a5:k===3?0xd4b9af:0xc2bbb2
    bandAt(7,[[.16,.002,seam],[.39,.003,seam],[.4,.003,trim],[.488,.003,trim],[.5,.003,seam],[.65,.002,seam]])
  }
  if(k===7||k===11||k===5){
    // Folded hood. The outer lip dips towards the centre of the back.
    const layers=[[.121,.156,1.252,.81],[.14,.167,1.284,.94],[.164,.176,1.361,1.09],
      [.159,.151,1.369,.73],[.114,.124,1.394,.61]]
    surface(b,layers.length,13,(j,i)=>{
      const [x,w,y,shade]=layers[j],t=i/6-1
      const fold=.007*Math.cos(t*9+j*.63),rise=1.432-y
      return [x-.138*t*t+fold,y+rise*Math.pow(Math.abs(t),1.25),t*w,
        tint(coat,shade+fold*7.9)]
    },false)
  }
  if(jacket){
    const dark=tint(coat,.63),edge=tint(coat,.89)
    const zipper=(j,d,offset)=>{
      const [x,y,z]=cloth(j,Math.PI)
      return [x-offset,y,z+d]
    }
    const rows=[[-.008,.0015,dark],[-.004,.0033,edge],[0,.0045,dark],[.004,.0033,edge],[.008,.0015,dark]]
    surface(b,12,near?rows.length:3,(j,i)=>{
      const [d,offset,c]=rows[near?i:i*2]
      return [...zipper(j,d,offset),c]
    },false)
    const [x,y]=zipper(9,0,.009)
    b.box(x,y-.009,0,.009,.021,.011,0xb6aea7,S.steel)
    if(near){
      b.box(x-.006,y-.017,0,.005,.014,.005,0x535350,S.steel)
      for(let j=1;j<10;j++){
        const a=zipper(j,0,.0036),c=zipper(j+1,0,.0036)
        const n=Math.max(2,Math.floor((c[1]-a[1])/.009))
        for(let l=0;l<n;l++){
          const [u,v]=lerp(a,c,l/n)
          b.quad([u-.001,v,-.003],[u-.001,v,.003],[u-.001,v+.003,.003],[u-.001,v+.003,-.003],edge)
        }
      }
    }
    for(const sign of sides){
      surface(b,5,3,(j,i)=>{
        const [x,y,z]=cloth(j+1,Math.PI+sign*(.425+j*.113)+(i-1)*.056)
        return [x-.0033,y,z-sign*.003,i===1?seam:tint(coat,.84)]
      },false)
    }
  }
  const neck=[
    [1.421,-.009,.076,.068,.62],[1.481,-.013,.058,.049,.74],
    [1.527,-.019,.051,.048,.844],[1.56,-.012,.059,.054,.775]
  ]
  surface(b,neck.length,near?18:9,(j,i,a)=>{
    const [y,x,d,h,c]=neck[j]
    return [x+d*Math.cos(a),y,h*Math.sin(a),tint(complexion,c-.14*Math.max(0,-Math.cos(a)))]
  })
  const scarf=k%3===1
  const band=scarf?accent:jacket?coat:seam
  const wrap=scarf?[
    [1.4,.109,.131,.66],[1.405,.128,.142,.87],[1.419,.138,.145,.97],
    [1.432,.141,.148,1],[1.442,.132,.135,.75],[1.444,.138,.141,.93],
    [1.456,.129,.131,.99],[1.475,.117,.123,1],[1.482,.098,.101,.87],
    [1.478,.059,.054,.59]
  ]:[[1.412,.115,.119,.74],[1.43,.107,.116,.925],[jacket?1.458:1.482,.082,.087,1],[jacket?1.468:1.485,.067,.062,.61]]
  surface(b,wrap.length,near?35:11,(j,i,a)=>{
    const [y,d,h,c]=wrap[j]
    const r=1+.025*Math.sin(5*a-.57*j)+.007*Math.cos(a*11)
    const drape=(scarf?.016:.012)*Math.cos(a)+.008*Math.sin(1.7*a+j*.314)
    const rib=near?.929+.071*(i%2):.973+.027*(i%2)
    return [-.02+d*r*Math.cos(a),y+drape,h*r*Math.sin(a),scale(band,c*rib)]
  })
  if(scarf){
    // Woven tail of the scarf, folded under the upper loop.
    const path=[[-.132,1.439,.056],[-.146,1.415,.068],[-.151,1.365,.05],
      [-.161,1.321,.041],[-.152,1.276,.053],[-.148,1.24,.062],[-.148,1.228,.065]]
    surface(b,path.length,near?17:7,(j,i)=>{
      const t=i/(near?16:6)*2-1,[x,y,z]=path[j]
      const fold=.004*Math.cos(t*7+j*.55)
      return [x+fold+.01*t*t,y+t*.009,z+t*.037,scale(accent,(j===5?.721:.88)+fold*17)]
    },false)
  }
}

// The hands rest across the thighs, one further forward than the other.
// The pads of the fingers turn down and follow the curve of the knee.
function clasped(b,skin,wrist,side,near){
  const [x,y,z]=wrist
  sweep(b,[[x+.018,y+.004,z+side*.017,.024,.021],[x-.014,y-.002,z-side*.021,.031,.023],
    [x-.032,y-.006,z-side*.053,.036,.019],[x-.042,y-.008,z-side*.07,.038,.017],
    [x-.051,y-.012,z-side*.084,.034,.014],[x-.058,y-.014,z-side*.092,.024,.007]],
    skin,near?11:7,[1,0,0])
  for(let n=0;n<4;n++){
    const u=x-.069+n*.016,v=z-side*.064,r=.0095-.00038*Math.abs(n-2)
    const length=[.053,.066,.072,.068][n]
    const bend=side===1?.651:1
    const path=[[u,y-.009,v,r],[u-.008,y-.011,v-side*length*.33,r],
      [u-.015,y-.011-.006*bend,v-side*length*.66,r*.95],[u-.018,y-.03*bend,v-side*length*.9,r*.83],
      [u-.018,y-.039*bend,v-side*length,r*.57],[u-.017,y-.042*bend,v-side*length,r*.23]]
    sweep(b,near?path:[path[0],path[2],path[3],path[5]],skin,near?6:4,[1,0,0])
    if(near){
      const nail=mix(tint(skin,1),tint(0xf6cbb2,1),.31)
      surface(b,3,4,(j,i)=>{
        const t=j/2,d=i/3*2-1
        const tip=lerp(path[3],path[4],t)
        return [tip[0]+d*.0054,tip[1]+.0058-.003*t-.0017*d*d,
          tip[2]-side*(.0057-.0016*t-.0017*d*d),tint(nail,.91+.11*t)]
      },false)
    }
  }
  sweep(b,[[x-.013,y+.004,z-side*.02,.014],[x+.001,y+.005,z-side*.037,.013],
    [x+.003,y+.007,z-side*.056,.013],[x-.005,y+.006,z-side*.074,.011],
    [x-.018,y+.003,z-side*.087,.009],[x-.025,y,z-side*.091,.004]],skin,near?7:4,[1,0,0])
}

function resting(b,skin,wrist,side,near){
  const [x,y,z]=wrist
  sweep(b,[[x+.022,y+.004,z+side*.009,.026,.021],[x-.027,y-.006,z-side*.01,.035,.021],
    [x-.067,y-.009,z-side*.017,.038,.016],[x-.089,y-.014,z-side*.018,.032,.011]],skin,near?10:7)
  const palm=mix(tint(skin,1),tint(0xe4b69c,1),.12)
  for(let i=0;i<4;i++){
    const u=x-.073,v=z+side*(i*.017-.044),r=.009-.00041*i
    const l=.086-.005*(i-1)**2
    sweep(b,[[u,y-.012,v,r],[u-.037,y-.018,v-side*.007,r*.97],
      [u-l+.01,y-.027,v-side*.009,r*.8],[u-l,y-.034,v-side*.009,r*.31]],palm,near?7:4)
  }
  sweep(b,[[x-.034,y-.001,z-side*.024,.017],[x-.058,y-.011,z-side*.052,.014],
    [x-.086,y-.027,z-side*.067,.011],[x-.092,y-.031,z-side*.068,.003]],palm,near?7:4)
}

// Single shoulder grip, with fingers returned under the webbing.
function shoulderGrip(b,skin,wrist,s,near){
  sweep(b,[[...wrist,.026,.021],[-.157,1.249,s*.128,.031,.023],
    [-.166,1.278,s*.115,.035,.019],[-.165,1.286,s*.109,.029,.012]],skin,near?10:7,[0,0,1])
  for(let n=0;n<4;n++){
    const y=1.305-.016*n
    sweep(b,[[-.162,y-.018,s*.131,.01],[-.164,y,s*.112,.0095],
      [-.143,y+.005,s*.092,.009],[-.124,y+.003,s*.085,.008]],skin,near?7:4,[0,1,0])
  }
}

function bareHand(b,skin,wrist,sign,near,handle){
  const [x,y,z]=wrist
  if(handle){
    // The top of the case handle is 845 mm above the pavement. The palm
    // rests on it while the fingertips return underneath the crossbar.
    sweep(b,[[x,y+.01,z,.026,.021],[x-.006,.866,z+.005,.035,.021],
      [x-.012,.846,z+.014,.039,.017],[x-.012,.838,z+.022,.034,.014]],skin,7,[1,0,0])
    for(let i=0;i<4;i++){
      const a=x-.038+i*.017,r=.009-.00036*i
      sweep(b,[[a,.847,.371,r],[a,.832,.38,r],[a,.811,.377,r],
        [a,.801,.356,r*.88],[a,.806,.339,r*.42]],skin,5,[1,0,0])
    }
    sweep(b,[[x-.026,.875,.349,.015],[x-.04,.853,.334,.012],
      [x-.045,.833,.329,.011],[x-.046,.826,.33,.003]],skin,6,[1,0,0])
    return
  }
  const knuckle=y-.083
  sweep(b,[[x,y+.016,z,.026,.023],[x-.006,y-.018,z,.03,.021],
    [x-.012,y-.055,z,.038,.019],[x-.015,knuckle,z,.036,.016],
    [x-.014,knuckle-.008,z,.023,.011]],skin,near?11:7,[1,0,0])
  for(let n=0;n<4;n++){
    const u=x-.041+n*.017,r=.0089-.0003*n
    const low=knuckle-.071+.0036*Math.pow(n-1.21,2)
    const bend=.017
    sweep(b,[[u,knuckle+.013,z,r],[u-.002,knuckle-.027,z-.003*sign,r*.95],
      [u+.002,low+.008,z-bend*sign,r*.78],[u+.003,low,z-(bend+.006)*sign,r*.24]],skin,near?7:4,[1,0,0])
  }
  sweep(b,[[x-.022,y-.018,z,.015],[x-.044,y-.041,z-.011*sign,.014],
    [x-.056,y-.071,z-.022*sign,.01],[x-.058,y-.077,z-.021*sign,.003]],skin,near?8:5,[0,0,1])
}

const phoneX=y=>-.318-(y-1.266)*.29
function holding(b,skin,wrist,d,near){
  const [x,y,z]=wrist
  const h=d===1?.006:-.004
  const palm=mix(tint(skin,1),tint(0xd29579,1),.138)
  sweep(b,[[x+.018,y-.004,z,.024,.021,.82],[x,y,z,.026,.021,.86],
    [-.272,1.218+h,d*.058,.033,.019],[-.288,1.231+h,d*.053,.039,.018],
    [-.302,1.235+h,d*.047,.035,.015],[-.309,1.238+h,d*.044,.029,.012]],
    palm,near?12:7,[0,1,0])
  // Four fingers curl around the two long edges. The thumbs remain on
  // the illuminated face of the device, at slightly different heights.
  for(let n=0;n<4;n++){
    const height=1.261+h-n*.017
    const end=.014+Math.abs(n-1)*.004,tipHeight=height+(1.45-n)*.002
    const r=.0092-.00044*n
    const path=[
      [phoneX(height)+.027,height-.004,d*.047,r*1.14,r*1.28,.925],
      [phoneX(height)+.008,height,d*.046,r,r,1.05],
      [phoneX(height)-.009,height+.001,d*.041,r*.94,r*.96,.91],
      [phoneX(height)-.014,height+.002,d*.032,r*.93,r*.9,1.03],
      [phoneX(tipHeight)-.014,tipHeight,d*end,r*.816,r*.74,1.04],
      [phoneX(tipHeight)-.012,tipHeight,d*(end-.006),r*.29,r*.31,.93]
    ]
    sweep(b,near?path:[path[0],path[2],path[3],path[5]],palm,near?9:4,[0,1,0])
    if(near){
      const nail=mix(palm,tint(0xf4c0ac,1),.375)
      surface(b,4,5,(j,i)=>{
        const a=j/3,t=i/4*2-1
        const across=end+.009-a*.011
        const u=(tipHeight-height)*(1-a)
        const v=tipHeight-u+t*.0058*(1-.46*a*a)
        return [phoneX(v)-.0214+n*.00044+.0015*(t*t+a*a),v,d*across,tint(nail,.928+.081*a)]
      },false)
    }
  }
  const tip=d===1?1.286:1.266
  sweep(b,[[-.267,1.229+h,d*.057,.018],[-.28,1.251+h,d*.043,.016],
    [phoneX(tip)+.027,tip-.008,d*.032,.011],[phoneX(tip)+.015,tip,d*.018,.01],
    [phoneX(tip)+.013,tip+.003,d*.013,.003]],palm,near?8:5,[0,1,0])
}

export function sleeves(b,opt){
  const {k,s,z,seated,phone,pocket,handle,rolling,coat,seam,complexion,near,grip,lean}=opt
  const rest=seated&&!phone,fold=rest&&(k===1||k===6||k===10)
  const bend=s*Math.sin(k*1.52+.8)
  const elbow=fold?[-.03+s*.015,1.116,z*1.168]:grip?[-.078,1.062,z*1.285]:phone?[.009,1.083,z*1.15]:rest?[-.041,1.112,z*1.222]:
    pocket?[.084,1.147,z*1.31]:[rolling&&handle?.142:.048+bend*.023,1.123,handle?.297:z*1.232]
  const wrist=fold?[-.223+s*.018,1.043+.23*lean+s*.018,s*.075]:grip?[-.159,1.226,s*.146]:phone?[-.25,1.202+s*.005,s*.079]:rest?[-.244+.037*bend,1.017+lean*.264,s*(.13+bend*.023)]:
    handle?[rolling?.159:-.062,.889,.35]:pocket?[-.101,1.012,z*.789]:[-.057+.04*bend,.883,z*1.377]
  const shoulder=[.005,1.334,z],rows=[]
  const shoulderRows=near?7:5
  for(let i=0;i<shoulderRows;i++){
    const t=i/(shoulderRows-1),a=t*Math.PI*.5,r=Math.sin(.24+a*.838)
    rows.push([.005,1.334+.043*Math.cos(a),z*(.552+.448*Math.sin(a)),
      .081*r,.064*r,.891+.098*Math.sin(a)])
  }
  rows.push([...lerp(shoulder,elbow,.298),.073,.076])
  // Continue the upper arm around the elbow with a rounded bend. The
  // cross-sections rotate gradually from the hanging sleeve to the cuff.
  const a=lerp(shoulder,elbow,grip?.64:.519),c=lerp(elbow,wrist,grip?.327:.412)
  const elbowRows=near?10:grip?6:4
  for(let i=0;i<elbowRows;i++){
    const t=i/(elbowRows-1)
    const p=lerp(lerp(a,elbow,t),lerp(elbow,c,t),t)
    const fold=near?.0023*Math.sin(t*21):0
    const r=.063+.005*Math.cos(Math.PI*t)+.003*Math.sin(8*t+k)+fold
    rows.push([...p,r,r*(1+.035*Math.sin(t*Math.PI)),.926+fold*13+.062*Math.cos(t*10)])
  }
  const cuff=[[.601,.057,.058,.98],[.68,.054,.052,.932],[.77,.051,.049,.89],
    [.806,.05,.05,.93],[.838,.045,.046,.83],[.88,.044,.044,.81],
    [.965,.042,.042,.8],[.996,.04,.04,.76],[1,.025,.025,.59]]
  for(const [t,r,h,v] of cuff){
    if(near||t===.68||t===.838||t>=.996)rows.push([...lerp(elbow,wrist,t),r,h,v])
  }
  sweep(b,rows,coat,near?16:8)
  if(near){
    for(const t of [.833,.962]){
      const r=t<.88?.048:.043
      sweep(b,[[...lerp(elbow,wrist,t),r,r],[...lerp(elbow,wrist,t+.012),r,r]],tint(coat,.591),14)
    }
  }
  if(pocket){
    sweep(b,[[...wrist,.037],[wrist[0]-.027,wrist[1]-.048,wrist[2]*.68,.03]],seam,6)
  }else if(grip)shoulderGrip(b,complexion,wrist,s,near)
  else if(fold)clasped(b,complexion,wrist,s,near)
  else if(rest)resting(b,complexion,wrist,s,near)
  else if(phone)holding(b,complexion,wrist,s,near)
  else bareHand(b,complexion,wrist,s,near,handle)
}

export function device(b,near){
  const black=0x171d24,slate=0x384551
  function border(y,z,dx,h,w,r,n){
    const out=[]
    for(let i=0;i<4;i++)for(let j=0;j<=n;j++){
      const a=i*Math.PI/2+j*Math.PI/(2*n)
      const u=y+(i<2?h/2-r:r-h/2)+Math.sin(a)*r
      const v=z+(i===0||i===3?w/2-r:r-w/2)+Math.cos(a)*r
      out.push([phoneX(u)+dx,u,v])
    }
    return out
  }
  const front=border(1.266,0,.006,.145,.073,.009,near?4:1)
  const back=border(1.266,0,-.006,.145,.073,.009,near?4:1)
  b.loft([front,back],black,S.rubber)
  b.fan(back,slate,S.rubber)
  b.fan(front,black,S.rubber)
  b.fan(border(1.266,0,.0066,.138,.066,.007,near?4:1),0x92b5c6,S.light)
  const island=border(1.316,-.015,-.007,.03,.031,.008,near?3:1)
  b.fan(island,black,S.rubber)
  if(near){
    for(const [h,z] of [[1.322,-.021],[1.31,-.021],[1.316,-.009]]){
      const at=e=>[phoneX(h)+e,h,z]
      b.bar(at(-.006),at(-.0084),.0056,0x596573,S.steel,9)
      b.bar(at(-.0084),at(-.0089),.0046,0x07121b,S.rubber,9)
      b.bar(at(-.0089),at(-.0091),.0021,0x18394a,S.steel,8)
    }
    b.bar([phoneX(1.325)-.007,1.325,-.009],[phoneX(1.325)-.0083,1.325,-.009],.0023,0xf5ebcd,S.steel,8)
    for(let i=0;i<5;i++){
      const y=1.219+.018*i
      b.fan(border(y,i%2?.006:-.005,.007,.013,.046,.004,2),i%2?0x45768c:0xdfede8,S.light)
    }
  }
}

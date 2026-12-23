import {S,tint} from '../rendering/geometry.js'
import {surface,sweep} from '../passengers/passenger-surface.js'
import {driverHead} from './train-driver-head.js'

const sides=[-1,1]
const navy=0x25394f,coat=0x30475e,cloth=0x1d2c3c,shirt=0xc6d4de,skin=0xd8a17c
const trim=0x738399,shoe=0x192128
const between=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const patch=(b,n,m,point)=>surface(b,n,m,point,false,S.cab)
const stitch=(b,path,c,n=8,axis=[0,0,1])=>sweep(b,path,c,n,axis,S.cab)

// Preserve the solid front and the outside wings of the tram console.
// The former full-depth solid ran right through the seated driver's knees.
export function driverFootwell(b,panel){
  const half=.313
  for(const [w,y,h,front,back,c] of [[1.995,1.242,.417,.22,.994,panel],[2.018,1.426,.102,.233,1.027,0x3b474f]]){
    const width=w*.5-half
    for(const d of sides)b.box(d*(half+width*.5),y,(front+back)*.5,width,h,back-front,c)
    b.box(0,y,(front+.596)*.5,2*half,h,.596-front,c)
  }
  b.box(0,.787,.815,.488,.158,.347,cloth,S.cab)
  b.box(0,.881,.844,.567,.039,.41,shoe,S.rubber)
  for(const d of sides)b.box(d*.135,.904,.83,.135,.014,.261,0x30363c,S.rubber)
  b.box(0,.949,1.284,.168,.485,.196,cloth,S.cab)
  b.box(0,1.22,1.282,.356,.16,.315,navy,S.cab)
}

// Waist, ribs, upper chest, collar. The shirt placket, lapels, tie and
// pocket all use the same local surface, including the forward lean.
function uniform(b,seat,hip,sprint){
  const tie=sprint?0xa32a3a:0xb52938
  const body=[
    [.006,.124,.14,.026,.55],[.032,.177,.146,.014,.73],[.079,.189,.135,.006,.84],
    [.131,.177,.126,0,.92],[.175,.181,.122,-.004,1],[.201,.169,.119,-.006,.9],
    [.244,.176,.121,-.011,.97],[.327,.187,.134,-.022,1],[.404,.209,.144,-.027,1],
    [.459,.213,.134,-.03,.96],[.51,.198,.115,-.032,1],[.552,.146,.091,-.033,1.01],
    [.569,.103,.076,-.034,.93],[.577,.063,.062,-.035,.74]
  ]
  surface(b,body.length,26,(j,i,a)=>{
    const [y,w,d,z,q]=body[j],u=Math.sin(a),v=Math.cos(a)
    const fold=.018*Math.sin(a*7+j*.55)+.011*Math.cos(a*11-j*.47)
    const shadow=.2*Math.abs(u)**5+.11*Math.max(0,-v)
    return [w*u*(1+fold),seat+y+.006*Math.sin(a*3+j*.9),
      hip+z-d*v*(1+fold),tint(navy,q*(1-shadow+fold*2))]
  },true,S.cab)
  const front=(x,h,layer,c)=>{
    let i=1
    while(i<body.length-1&&body[i][0]<h)i++
    const a=body[i-1],d=body[i],t=(h-a[0])/(d[0]-a[0])
    const [,w,r,z]=between(a,d,t)
    const depth=r*Math.sqrt(Math.max(.01,1-(x/w)**2))
    return [x,seat+h,hip+z-depth-layer,c]
  }
  const neck=[[.524,.083,.073,.54],[.573,.064,.059,.77],[.624,.058,.056,.84],[.683,.052,.054,.81],[.736,.052,.053,.68]]
  surface(b,neck.length,16,(j,i,a)=>{
    const [h,w,r,shade]=neck[j]
    return [w*Math.sin(a),seat+h,hip-.048-.014*j*.5-r*Math.cos(a),tint(skin,shade)]
  },true,S.cab)
  const stand=[[.542,.09,.094,.72],[.573,.08,.086,.89],[.595,.072,.076,1],[.599,.061,.064,.76]]
  surface(b,stand.length,20,(j,i,a)=>{
    const [h,w,r,q]=stand[j]
    return [w*Math.sin(a),seat+h-.011*Math.cos(a),hip-.055-r*Math.cos(a),tint(shirt,q)]
  },true,S.cab)
  const panel=[[.284,.014],[.344,.042],[.404,.069],[.459,.092],[.499,.103],[.532,.083],[.559,.064]]
  patch(b,panel.length,9,(j,i)=>{
    const [h,w]=panel[j],q=i/4-1
    return front(w*q,h,.006,tint(shirt,.93-.21*Math.abs(q)**2+.02*Math.cos(q*8)))
  })
  const blade=[[.278,.012],[.356,.022],[.436,.018],[.506,.013],[.519,.01],[.526,.014],[.548,.024],[.559,.019]]
  patch(b,blade.length,5,(j,i)=>{
    const [h,w]=blade[j],q=i/2-1
    const point=front(w*q-.0015,h,.012+.003*(1-q*q),tint(tie,(j===4?.57:.97)-q*.124))
    if(h>.46)point[2]=Math.min(point[2],hip-.174+(h-.48)*.205+.003*q*q)
    return point
  })
  for(const d of sides){
    const lapel=[[.247,.002,.023],[.332,.026,.07],[.405,.047,.124],
      [.469,.073,.137],[.487,.079,.12],[.499,.083,.145],[.538,.07,.111],[.556,.056,.083]]
    patch(b,lapel.length,5,(j,i)=>{
      const [h,u,v]=lapel[j],t=i/4
      return front(d*(u+(v-u)*t),h,.009+.006*(1-t),tint(coat,[.64,1.16,1,.965,.68][i]))
    })
    const collar=[[.501,.044,.046,.174,.173],[.53,.031,.067,.17,.154],
      [.552,.018,.076,.163,.136],[.574,.021,.074,.15,.113],[.592,.049,.062,.123,.093]]
    patch(b,collar.length,4,(j,i)=>{
      const [h,u,v,r1,r2]=collar[j],t=i/3
      return [d*(u+(v-u)*t),seat+h,hip-r1+t*(r1-r2)-.009*Math.sin(t*Math.PI),
        tint(shirt,[.91,1.104,1,.83][i])]
    })
    patch(b,3,7,(j,i)=>front(d*(.083+i*.014),.375+j*.008+i*.002,.007,tint(coat,j===1?1.19:.76)))
  }
  // Slim piping, a brushed badge and a button at the overlap.
  patch(b,3,5,(j,i)=>front(.102+.014*i,.403+.009*j+.002*i,.015,j===1?0xc6c9bf:trim))
  patch(b,2,5,(j,i)=>front(.103+.013*i,.402+.004*j+.002*i,.017,tie))
  const [x,y,z]=front(.005,.238,.009,navy)
  b.bar([x,y,z],[x,y,z-.006],.011,0x111921,S.cab,9)
}

function sleeve(b,side,shoulder,elbow,wrist){
  const rows=[]
  for(let i=0;i<6;i++){
    const a=i/5*Math.PI*.5,r=Math.sin(.155+a*.9)
    rows.push([shoulder[0]-.053*side*Math.cos(a),shoulder[1]+.052*Math.cos(a),shoulder[2],
      .077*r,.073*r,.91+.045*Math.sin(a)])
  }
  const a=between(shoulder,elbow,.645),c=between(elbow,wrist,.337)
  rows.push([...between(shoulder,elbow,.27),.075,.071])
  for(let j=0;j<7;j++){
    const t=j/6,fold=.004*Math.sin(17*t)
    const p=between(between(a,elbow,t),between(elbow,c,t),t)
    rows.push([...p,.068+fold,.064+fold,.966+fold*19])
  }
  for(const [t,r,q] of [[.476,.063,1],[.576,.057,.92],[.613,.059,1],[.68,.053,.86],
    [.731,.055,.976],[.87,.047,.97],[.901,.048,1],[.923,.047,.87],[.927,.039,.74]]){
    rows.push([...between(elbow,wrist,t),r,r,q])
  }
  stitch(b,rows,navy,11)
  const ribbon=(from,to,r,c)=>stitch(b,[[...between(elbow,wrist,from),r],[...between(elbow,wrist,to),r]],c,12)
  ribbon(.824,.839,.0515,trim)
  stitch(b,[[...between(elbow,wrist,.906),.041],[...between(elbow,wrist,.996),.041],
    [...between(elbow,wrist,1.002),.039],[...between(elbow,wrist,1.009),.023],
    [...between(elbow,wrist,1.011),.009]],shirt,12)
}

// The fingers wrap around the actual horizontal grip. The four paths
// have different lengths and end underneath the grip, opposite the thumb.
function handle(b,d,wrist,centre,r){
  const [x,y,z]=centre
  const pt=(u,v,w)=>[x+d*u,y+v,z+w]
  stitch(b,[[...wrist,.031,.023],[...pt(-.012,r+.024,.049),.038,.023],
    [...pt(-.002,r+.018,.023),.043,.021],[...pt(.002,r+.017,-.005),.041,.019],
    [...pt(.003,r+.009,-.021),.036,.013]],skin,10,[1,0,0])
  for(let n=0;n<4;n++){
    const u=-.028+.019*n,width=.0104-.00043*n
    const finger=[]
    for(let i=0;i<7;i++){
      const t=i/6,a=t*(2.55-.064*(n-1)**2)-.078
      const radius=r+width-.001
      const p=pt(u+t*.004,radius*Math.cos(a),-radius*Math.sin(a))
      finger.push([...p,width*(i===6?.42:1-.087*t),width*(i===6?.42:1),1-.26*t])
    }
    stitch(b,finger,skin,6,[1,0,0])
  }
  stitch(b,[[...pt(-.016,r+.022,.044),.015],[...pt(-.036,r+.012,.039),.016],
    [...pt(-.044,r*.72,r+.008),.014],[...pt(-.046,.003,r+.012),.012],
    [...pt(-.045,-.012,r+.008),.011],[...pt(-.042,-.021,r-.002),.004],
    [...pt(-.041,-.022,r-.004),.0004]],skin,7,[1,0,0])
}

function restingHand(b,wrist){
  stitch(b,[[...wrist,.032,.024],[.38,1.561,.925,.039,.024],
    [.391,1.554,.889,.042,.022],[.398,1.549,.862,.04,.019],
    [.399,1.546,.849,.032,.014]],skin,10,[1,0,0])
  for(let i=0;i<4;i++){
    const x=.371+i*.019,z=.78+.005*(i-1)**2,r=.0104-i*.0005
    stitch(b,[[x,1.548,.868,r],[x+.004,1.549,.84,r],[x+.008,1.543,z+.024,r*.95],
      [x+.009,1.531,z+.006,r*.83],[x+.009,1.528,z,r*.38]],skin,7,[1,0,0])
    patch(b,3,4,(j,l)=>{
      const t=l/3,q=j-1
      return [x+.009+.0056*q,1.548-t*.006-.002*q*q,z+.019-.013*t,0xedbaa4]
    })
  }
  stitch(b,[[.359,1.557,.921,.015],[.34,1.548,.895,.014],
    [.338,1.538,.87,.012],[.345,1.535,.849,.01],[.352,1.534,.847,.006]],skin,8,[1,0,0])
}

function lowerBody(b,d,seat,hip,sprint){
  const front=(v,h)=>[d*v,seat+h]
  const foot=sprint?.958:.911
  const z=hip-(sprint?.446:.401)
  const knee=sprint?.056:.018
  // The driving chair has a deeper cushion and its own footrest. The
  // thighs descend towards the footwell before the edge of the desk.
  stitch(b,[
    [...front(.091,.083),hip+.073,.08,.066],
    [...front(.099,.086),hip,.091,.088],
    [...front(.109,.084),hip-.153,.084,.085],
    [...front(.119,.077),hip-.212,.08,.077],
    [...front(.127,knee+.006),z+.115,.077,.068],
    [...front(.136,knee),z+.062,.076,.065],
    [...front(.139,knee-.008),z+.025,.074,.065],
    [...front(.14,knee-.04),z,.072,.062],
    [...front(.142,knee-.082),z-.007,.069,.061],
    [d*.142,foot+.304,z-.021,.068,.071],[d*.14,foot+.203,z-.009,.057,.058],
    [d*.14,foot+.142,z-.004,.059,.062],[d*.14,foot+.119,z-.011,.063,.065],
    [d*.14,foot+.082,z-.011,.057,.061]
  ],cloth,10,[1,0,0])
  const shoePath=[[0,.139,-.062,.056],[.024,.14,-.063,.059],[.032,.134,-.067,.057],
    [.07,.131,-.065,.058],[.094,.088,-.03,.055],[.117,.06,0,.048]]
  surface(b,shoePath.length,12,(j,i,a)=>{
    const [h,r,u,w]=shoePath[j]
    return [d*.14+w*Math.sin(a),foot+h,z+u+r*Math.cos(a),j<2?0x10161b:shoe]
  },true,S.cab)
}

export function fitDriver(b,car,mat,kind,setback=0){
  const sprint=kind==='sprint',regional=kind==='regional'
  const first=b.p.length
  const seat=sprint?1.3755:1.3415,hip=sprint?2.937:1.296
  uniform(b,seat,hip,sprint)
  for(const d of sides){
    lowerBody(b,d,seat,hip,sprint)
    const shoulder=[d*.183,seat+.477,hip-(d<0?.069:.042)]
    const elbow=sprint?[d*.307,1.661,2.699]:d<0?[-.421,1.651,1.064]:[.291,1.586,1.197]
    const wrist=sprint?[d*.462,1.771,2.414]:d<0?[-.581,1.746,.829]:[.369,1.572,.965]
    sleeve(b,d,shoulder,elbow,wrist)
    if(sprint)handle(b,d,wrist,[d*.497,1.718,2.329],.024)
    else if(d<0)handle(b,d,wrist,[-.636,1.684,.739],.031)
    else restingHand(b,wrist)
  }
  // regionalFront transforms its fitted cab this way. Do the same for
  // the uniform and arms but keep the portrait's natural proportions.
  const at=[0,seat+.633,hip-.074]
  if(regional){
    for(let i=first;i<b.p.length;i+=3){
      b.p[i]*=.972;b.p[i+1]+=.328;b.p[i+2]=.235+setback+b.p[i+2]*1.136
    }
    at[1]+=.328;at[2]=.235+setback+at[2]*1.136
  }
  return driverHead(car,mat,at,kind)
}

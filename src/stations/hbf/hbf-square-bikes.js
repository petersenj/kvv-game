import { S } from '../../rendering/geometry.js'
import { iron, local, print } from './hbf-square-parts.js'

const rubber=0x202426,silver=0xd4d7d1
const frames=[0xa33f32,0xc0c7ca,0x457193,0x343b37,0x824b34,0xd18f34,0x417162,0x272c34]

function graphics({art}){
  // Spokes and reflector on a cut-out disc. The tyre itself is a solid
  // annular mesh, so each wheel still has thickness when seen end-on.
  art.tile('spokes',160,160,p=>{
    p.strokeStyle='#cdd1ce';p.lineWidth=1.6
    p.beginPath()
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10
      p.moveTo(80,80);p.lineTo(80+75*Math.cos(a),80+75*Math.sin(a))
    }
    p.stroke()
    p.beginPath();p.arc(80,80,74.5,0,Math.PI*2);p.lineWidth=6;p.stroke()
    p.fillStyle='#ffba31';p.fillRect(107,106,11,14)
    p.fillStyle='#9da5a2';p.beginPath();p.arc(80,80,7,0,Math.PI*2);p.fill()
  })
  art.tile('nextbike',240,146,(p,w,h)=>{
    p.beginPath();p.moveTo(1,8);p.lineTo(231,7);p.lineTo(206,107)
    p.quadraticCurveTo(180,141,60,141);p.closePath()
    p.fillStyle='#f9f8ef';p.fill();p.clip()
    p.fillStyle='#ca1732';p.beginPath();p.moveTo(0,0);p.lineTo(w,0)
    p.quadraticCurveTo(w*.69,98,0,127);p.closePath();p.fill()
    print(p,'KVV.nextbike',w*.45,39,w*.72,'bold italic 27px Arial','#fff')
    print(p,'KVV',w*.54,h*.804,40,'bold italic 14px Arial','#9c2735')
  })
  art.tile('badge',160,36,(p,w,h)=>{
    p.beginPath();p.roundRect(1,1,w-2,h-2,17)
    p.fillStyle='#be1731';p.fill()
    print(p,'KVV.nextbike',w/2,19,w*.81,'bold italic 21px Arial','#fff')
  })
  for(const front of [true,false])art.tile(front?'rental':'rentalBack',front?174:87,front?512:256,p=>{
    if(!front)p.scale(.5,.5)
    const w=174,h=512
    p.beginPath();p.roundRect(2,2,w-4,h-4,[85,85,11,11])
    p.fillStyle='#cf1830';p.fill();p.clip()
    p.fillStyle='#fffcf6';p.beginPath();p.arc(w/2,91,67,0,2*Math.PI);p.fill()
    for(const x of [64,112]){
      p.beginPath();p.strokeStyle='#292e31';p.lineWidth=5
      p.arc(x,88,17,0,2*Math.PI);p.stroke()
    }
    p.beginPath();p.moveTo(47,61);p.quadraticCurveTo(60,93,76,77)
    p.quadraticCurveTo(72,59,47,61);p.fillStyle='#292e31';p.fill()
    p.beginPath();p.moveTo(63,103);p.bezierCurveTo(84,101,83,60,107,62);p.stroke()
    print(p,'KVV.nextbike',87,126,110,'bold italic 16px Arial')
    if(!front)return
    print(p,'5400  /  Hauptbahnhof',87,188,156,'bold 14px Arial','#fff')
    p.fillStyle='#faf8f3';p.fillRect(0,211,w,234)
    p.fillStyle='#bc1632';p.fillRect(22,222,130,38)
    print(p,'DOWNLOAD',87,234,119,'bold 16px Arial','#fff')
    print(p,'nextbike APP',87,250,119,'bold 14px Arial','#fff')
    const steps=[['Anmelden','Konto in der App anlegen'],['Ausleihen','QR-Code am Rad scannen'],
      ['Zurückgeben','Hier abstellen und abschließen']]
    for(let j=0;j<steps.length;j++){
      const y=292+55*j
      p.fillStyle='#c73740';p.beginPath();p.arc(22,y,11,0,2*Math.PI);p.fill()
      print(p,String(j+1),22,y+1,19,'bold 15px Arial','#fff')
      print(p,steps[j][0],98,y-7,112,'bold 13px Arial','#8a192a')
      print(p,steps[j][1],98,y+8,124,'11px Arial')
    }
    print(p,'KVV.nextbike',87,475,135,'bold italic 17px Arial','#fff')
  })
}

function wheel({b,art},x){
  const ring=(r,z)=>Array.from({length:20},(_,i)=>{
    const a=2*Math.PI*i/20
    return [x+r*Math.cos(a),.341+r*Math.sin(a),z]
  })
  b.loft([ring(.303,-.018),ring(.342,-.018),ring(.342,.018),ring(.303,.018)],rubber,S.rubber)
  art.panel('spokes',x,.341,0,.654,.654,S.matte,[1.34,1.35,1.32])
}

function seat(b,y){
  const contour=[[-.333,.046],[-.277,.081],[-.216,.078],[-.147,.038],[-.061,.026],
    [-.061,-.026],[-.147,-.038],[-.216,-.078],[-.277,-.081],[-.333,-.046]]
  const ring=(h,k)=>contour.map(([x,z])=>[x,y+h,k*z])
  const base=ring(-.021,.76),top=ring(.044,.875)
  b.loft([base,ring(.013,1),top],rubber,S.rubber)
  b.fan(top,rubber,S.rubber)
  b.fan(base.reverse(),rubber,S.rubber)
}

function bike(ctx,rental){
  const {b,art,rand}=ctx
  const paint=rental?silver:frames[Math.floor(rand()*frames.length)]
  const tube=(a,d,r=.016,c=paint)=>b.bar(a,d,r,c,S.paint,4)
  const axle=[-.533,.341,0],front=[.533,.341,0],chain=[-.058,.29,0]
  const joint=[-.166,.696,0],head=[.386,.708,0],bar=[.34,1.02,0]
  const saddle=.842+rand()*.147
  wheel(ctx,-.533)
  wheel(ctx,.533)
  tube(axle,chain)
  tube(axle,joint,.014)
  tube(chain,joint,.027)
  tube(joint,[-.216,saddle,0],.014,silver)
  if(!rental&&rand()>.42)tube(joint,head,.021)
  tube(chain,head,rental?.045:.027)
  tube(front,head,.024)
  tube(head,bar,.02,silver)
  tube([.341,1.023,-.243],[.341,1.023,.243],.015,silver)
  for(const s of [-1,1])tube([.34,1.022,s*.243],[.23,1.012,s*.285],.022,rubber)
  seat(b,saddle)
  b.bar([-.055,.291,-.041],[-.055,.291,.041],.075,iron,S.steel,7)
  const angle=saddle*31,dx=.143*Math.cos(angle),dy=.143*Math.sin(angle)
  for(const s of [-1,1]){
    const x=chain[0]+s*dx,y=chain[1]+s*dy
    tube([chain[0],chain[1],s*.052],[x,y,s*.069],.012,iron)
    b.box(x,y,s*.117,.081,.017,.108,rubber,S.rubber)
  }
  if(rental){
    // Sloping red and white covers over the rear wheels on the KVV fleet.
    for(const s of [-1,1])art.panel('nextbike',-.397,.532,s*.052,.704*s,.419,S.matte,[1.64,1.52,1.36])
    b.box(-.408,.727,0,.641,.037,.139,rubber)
    b.box(-.702,.692,0,.046,.039,.078,0xc83331,S.paint)
    b.box(.568,.817,0,.268,.024,.314,iron)
    tube([.371,.767,0],[.568,.813,0],.021,iron)
    tube([.562,.809,0],[.562,.74,0],.014,iron)
    for(const s of [-1,1]){
      const onFrame=(t,d)=>[chain[0]+.444*t-.69*d,chain[1]+.418*t+.73*d,s*.046]
      const l=s===1?.348:.84,r=s===1?.84:.348
      art.stamp('badge',onFrame(l,-.032),onFrame(r,-.032),onFrame(r,.032),onFrame(l,.032),S.matte,[1.5,1.42,1.32])
      tube([.446,.817,s*.147],[.381,.933,s*.183],.009,iron)
      tube([.386,.933,s*.183],[.728,.933,s*.183],.012,iron)
      tube([.71,.817,s*.147],[.724,.935,s*.183],.011,iron)
    }
    tube([.721,.937,-.183],[.721,.937,.183],.012,iron)
    b.box(.712,.88,0,.036,.126,.305,0xc6172d,S.paint)
    art.stamp('badge',[.736,.843,.146],[.736,.843,-.146],[.736,.926,-.146],[.736,.926,.146],S.matte,[1.5,1.42,1.32])
    b.box(.562,.726,0,.077,.068,.093,0xf5eddc,S.paint)
  }else if(rand()<.58){
    tube([-.817,.731,0],[-.162,.731,0],.014,iron)
    tube(axle,[-.748,.731,0],.009,silver)
  }
}

function stand(b,x,z){
  const loop=[[-.395,-.01],[-.395,.594],[-.351,.706],[-.26,.745],[.26,.745],[.351,.706],[.395,.594],[.395,-.01]]
  let a
  for(const [u,y] of loop){
    const p=[x+u,y,z]
    if(a)b.bar(a,p,.024,silver,S.steel,5)
    a=p
  }
}

// Each rack is laid out in its own bearing. Leave occasional gaps between
// the private bicycles and vary yaw and seat height without Math.random().
function rack(ctx,x,z,count,spacing,yaw,kind='private'){
  const rental=kind==='rental'
  const stagger=kind==='curb'?.051:.183
  const {b,rand}=ctx
  local(ctx,x,z,yaw,()=>{
    for(let i=0;i<count;i++){
      const v=i*spacing
      if(kind==='crossing'&&(i===5||i===6))continue
      local(ctx,0,v,kind==='curb'?.86:0,()=>{
        stand(b,0,0)
        if((kind==='private'||kind==='curb')&&i%5===3)return
        const turn=!rental&&rand()<.49?Math.PI:0
        local(ctx,(rand()-.5)*stagger,.119,turn+(rand()-.5)*.176,()=>bike(ctx,rental))
      })
    }
  })
}

function rentalPylon(ctx){
  const {b,art}=ctx
  local(ctx,-39.82,20.66,.25,()=>{
    b.box(0,.881,0,.574,1.776,.142,iron,S.steel)
    b.bar([0,1.751,-.07],[0,1.751,.07],.288,iron,S.steel,14)
    for(const s of [-1,1])art.panel(s>0?'rental':'rentalBack',0,1.029,.084*s,.634*s,2.067,S.matte,[1.5,1.44,1.31])
    b.bar([0,1.87,0],[0,2.39,0],.031,silver,S.steel,5)
    // Circular photovoltaic panel pitched towards the sun.
    b.bar([0,2.354,-.032],[0,2.39,0],.356,silver,S.steel,20)
    b.bar([0,2.387,-.003],[0,2.398,.007],.331,0x293f5d,S.glass,20)
    for(const x of [-.164,0,.164]){
      const d=Math.sqrt(.327**2-x*x)
      b.bar([x,2.399+.664*d,.008-.747*d],[x,2.399-.664*d,.008+.747*d],.005,0x8c9daa,S.steel,3)
    }
  })
}

export function buildBikes(ctx){
  graphics(ctx)
  rentalPylon(ctx)
  const beforeBikes={solid:ctx.b.idx.length,ink:ctx.art.idx.length}
  // Keep the kerb cut and painted crossing east of the KVV pylon clear.
  rack(ctx,-46.61,20.66,8,.787,-Math.PI/2,'rental')
  rack(ctx,-39.04,20.66,4,.787,-Math.PI/2,'rental')
  // 274291113 lies under the right edge of the station canopy. Break the
  // row at the structural column and keep the five sets of doors clear.
  rack(ctx,-55.65,45.09,3,.764,0)
  rack(ctx,-55.65,49.94,8,.789,0)
  // DB cycle stands 1324391522 east of the stairway. The two breaks line
  // up with the pedestrian crossing on the station side of the tracks.
  rack(ctx,-37.28,48.94,13,.962,-Math.PI/2+.061,'crossing')
  rack(ctx,-37.49,52.52,12,1.057,-Math.PI/2+.061,'crossing')
  // Angle the stands on narrow strip 230761871 to leave the drainage
  // grate at v = -4.76 and the bend of track 21 clear.
  rack(ctx,8.39,55.25,13,1.281,-Math.PI/2-.00392,'curb')
  return beforeBikes
}

import * as T from 'three'
import { canvas, decal } from './geometry.js'
import { Parts, mount, cabMaterial, ink, seal, trim, alloy, steel, rubber, enamel, powder,
  automatic, rain, doors, ready, emergency } from './cab-parts.js'
import { buildShell } from './cab-shell.js'
import { instruments } from './cab-instruments.js'

function dashboard(root,material) {
  const b=new Parts()
  // The desk curls around both knees. The deep kick panel closes the area
  // between the bottom of the windscreen and the floor.
  const row=(y,z,bend)=>[-1.34,-1.19,-1.03,-.915,-.812,-.748,.748,.812,.915,1.03,1.19,1.34].map(x=>
    [x,y,z+bend*Math.min(1,Math.max(0,Math.abs(x)-.749)*2.1)**1.64])
  b.loft([row(-1.75,-1.45,0),row(-.49,-1.665,0),row(-.456,-1.655,0),
    row(-.446,-1.636,0),row(-.446,-1.22,0),row(-.462,-1.11,.008),
    row(-.519,-.891,.193),row(-.576,-.72,.293),row(-.589,-.706,.296)],0x47535d,powder,false)
  b.loft([row(-.589,-.706,.296),row(-.6,-.696,.302),row(-.641,-.696,.302),
    row(-.671,-.712,.299)],ink,rubber,false)
  b.loft([row(-.671,-.712,.299),row(-.679,-.717,.299),row(-.683,-.784,.28),
    row(-.754,-.927,.29),row(-.835,-.94,.277),row(-1.75,-.964,.29)],0x344048,powder,false)
  b.box(0,-.465,-1.634,2.63,.092,.063,ink,rubber)
  for(const d of [-1,1]){
    // Recessed demister outlets and the vertical outer ends of the desk.
    b.box(d*.924,-.445,-1.498,.539,.018,.137,seal,rubber)
    for(let i=0;i<5;i++)b.box(d*.924,-.435,-1.551+.026*i,.534,.012,.008,trim,powder)
    for(let i=0;i<7;i++)b.box(d*(.689+.078*i),-.435,-1.498,.008,.013,.131,ink,powder)
    b.box(d*1.216,-.44,-1.298,.162,.026,.22,trim,powder)
    b.box(d*1.223,-.425,-1.296,.108,.009,.15,seal,rubber)
    for(let i=0;i<6;i++)b.box(d*1.223,-.42,-1.352+i*.023,.113,.013,.012,ink,rubber)
    b.box(d*1.267,-1.153,-.791,.108,1.043,.742,trim,powder)
    b.box(d*.778,-.819,-.938,.191,.099,.085,ink,rubber)
  }
  // Lower console, knee pads and a recessed footwell heater.
  b.bezel(0,-1.099,-.966,1.315,.643,.046,.048,0x243139,powder,.017)
  b.bezel(0,-1.099,-.931,1.277,.605,.022,.042,trim,powder)
  b.studs(0,-1.099,-.909,1.193,.523,.008)
  for(const d of [-1,1]) {
    b.bezel(d*.383,-.973,-.916,.339,.199,.043,.045,ink,rubber,.015)
    b.bezel(d*.383,-.973,-.877,.302,.163,.012,.033,0x29323a,rubber)
  }
  b.bezel(0,-1.228,-.916,.563,.192,.022,.016,seal,rubber)
  for(let i=0;i<8;i++)b.box(0,-1.153-.021*i,-.889,.535,.009,.013,trim,powder)
  b.bezel(0,-.512,-1.43,1.551,.323,.178,.065,0x354149,powder,.028)
  b.bezel(0,-.505,-1.32,1.562,.246,.067,.041,ink,rubber,.015)
  b.mesh(material,root)
}

// Items on the side shelves come into view when checking a platform.
function sideEquipment(root,material) {
  for(const d of [-1,1]) {
    const g=mount(root,d*.989,-.478,-1.017,-1.389)
    const b=new Parts()
    b.bezel(0,0,-.021,.285,.323,.026,.023,ink,rubber)
    b.bezel(0,0,.002,.269,.304,.011,.016,trim,powder)
    b.studs(0,0,.013,.238,.273)
    // Rotatable louvres for the side-window defroster.
    b.turn(0,.27,-.031,[[0,.087],[.013,.09],[.018,.085]],ink,rubber,32)
    b.turn(0,.27,-.015,[[0,.083],[.005,.08],[.007,.078]],alloy,steel,32)
    b.turn(0,.27,-.009,[[0,.078],[.003,.075]],seal,rubber,32)
    for(let i=-4;i<=4;i++){
      const span=Math.sqrt(.075**2-(i*.016)**2)
      b.box(0,.27+i*.016,-.004,2*span,.008,.01,trim,powder)
    }
    b.bezel(0,.27,-.001,.055,.024,.009,.006,ink,rubber)
    if(d===-1){
      // Radio handset, contoured grip, earpiece, cradle and coiled lead.
      b.bezel(.027,0,.01,.14,.278,.032,.02,seal,rubber)
      b.bezel(.027,0,.038,.071,.224,.042,.018,ink,powder)
      for(const k of [-1,1]){
        b.bezel(.027,k*.094,.039,.112,.088,.05,.024,ink,rubber,.015)
        b.bezel(.027,k*.094,.086,.091,.064,.007,.012,0x303b43,powder)
        for(let i=0;i<5;i++)b.box(.027,k*.094+(i-2)*.009,.094,.064,.004,.002,seal,rubber)
      }
      b.bezel(.064,0,.056,.009,.059,.012,.004,0xff9836,enamel)
      b.turn(-.084,-.116,.012,[[0,.022],[.012,.02],[.017,.015]],ink,rubber,12)
      const cord=[[-.084,-.116,.024]]
      for(let j=0;j<=138;j++){
        const a=j*Math.PI/4
        cord.push([-.084+.013*Math.cos(a),-.111+j*.0015,.048+.013*Math.sin(a)])
      }
      cord.push([-.018,.103,.057])
      for(let j=1;j<cord.length;j++)b.bar(cord[j-1],cord[j],.004,seal,rubber,6)
    }else{
      // Recessed loudspeaker and two rotary audio controls.
      b.bezel(0,.038,.012,.216,.164,.009,.019,seal,rubber)
      for(let j=0;j<12;j++)b.box(0,.106-j*.012,.023,.196,.007,.007,0x263138,powder)
      for(const x of [-.062,.062]){
        b.turn(x,-.088,.013,[[0,.038],[.007,.037],[.012,.034]],ink,rubber,24)
        b.turn(x,-.088,.024,[[0,.03],[.023,.03],[.027,.026]],0x58656a,enamel,24)
        b.bar([x,-.088,.052],[x+.013,-.07,.052],.0024,0xe9eff0,enamel)
      }
    }
    b.mesh(material,g)
  }
}

const switches=[
  // Symbol, cap colour, material or state signal.
  ['lamp',0xe8eddf,enamel],['high',0x398bb3,enamel],['wipe',0x71d6ee,rain],
  ['bell',0xffcc48,enamel],['auto',0x6feacf,automatic],['hazard',0xc54636,enamel],
  ['left',0xededdb,enamel],['release',0xffc749,doors],['close',0x4fe9b6,ready],['right',0xbad3d6,enamel]
]
const keyX=i=>-.439+i*.092+(i>2?.026:0)+(i>5?.024:0)

function inscriptions() {
  return canvas(1840,434,(p,w,h)=>{
    p.translate(w/2,h/2)
    p.scale(1800,-1800)
    p.lineWidth=.0028;p.lineJoin='round';p.lineCap='round'
    const stroke=(...points)=>{
      p.beginPath()
      for(let j=0;j<points.length;j+=2)p.lineTo(points[j],points[j+1])
      p.stroke()
    }
    const arrow=(x,y,d)=>{
      stroke(x-.011*d,y,x+.011*d,y)
      stroke(x+.003*d,y+.008,x+.011*d,y,x+.003*d,y-.008)
    }
    for(const [i,[symbol]] of switches.entries()){
      p.save()
      p.translate(keyX(i),.053)
      p.strokeStyle=[1,2,4,5].includes(i)?'#eff7fc':'#121b21'
      if(symbol==='lamp'||symbol==='high'){
        p.beginPath();p.arc(.005,0,.013,-Math.PI/2,Math.PI/2);p.closePath();p.stroke()
        for(let j=-1;j<2;j++)stroke(-.014,j*.008-(i?0:.005),-.001,j*.008)
      } else if(symbol==='wipe'){
        p.beginPath();p.arc(0,-.018,.032,.31*Math.PI,.69*Math.PI);p.lineTo(0,-.013);p.closePath();p.stroke()
        stroke(0,-.013,.003,.006)
      } else if(symbol==='hazard'){
        stroke(-.016,-.011,0,.014,.016,-.011,-.016,-.011)
        stroke(-.008,-.006,0,.006,.008,-.006,-.008,-.006)
      } else if(symbol==='bell'){
        stroke(-.013,-.009,-.009,-.003,-.008,.009,0,.014,.008,.009,.009,-.003,.013,-.009,-.013,-.009)
        stroke(-.002,-.013,.002,-.013)
      } else if(symbol==='auto'){
        stroke(-.011,-.013,0,.013,.011,-.013);stroke(-.007,-.004,.007,-.004)
      } else if(symbol==='left'||symbol==='right'){
        arrow(0,0,symbol==='left'?-1:1)
      } else {
        const d=symbol==='release'?-1:1
        for(const j of [-1,1]) {
          stroke(j*.014,.011,j*.014,-.011)
          stroke(j*(.007-d*.003),.007,j*(.007+d*.003),0,j*(.007-d*.003),-.007)
        }
      }
      p.restore()
    }
  })
}

function switchBank(root,material){
  const g=mount(root,0,-.485,-1.018,-1.295)
  const b=new Parts()
  b.bezel(0,0,-.039,1.596,.257,.044,.026,0x4a565e,powder,.014)
  const plates=[[-.347,.274],[-.045,.274],[.304,.373]]
  for(const [x,w] of plates) {
    b.bezel(x,0,.003,w,.225,.004,.014,seal,rubber)
    b.bezel(x,0,.006,w-.006,.217,.004,.012,0x35414a,powder)
    b.studs(x,0,.01,w-.028,.19,.004)
  }
  for(const [i,[,color,mode]] of switches.entries()){
    const x=keyX(i)
    b.turn(x,.053,.01,[[0,.039],[.006,.038],[.008,.033]],seal,rubber,24)
    b.turn(x,.053,.017,[[0,.033],[.005,.032],[.007,.03]],0x818b8e,steel,24)
    b.turn(x,.053,.023,[[0,.029],[.004,.028],[.005,.026]],ink,rubber,24)
    b.turn(x,.053,.027,[[0,.025],[.004,.025],[.007,.022]],color,mode,28)
    if(i===0||i===2||i===3||i===5){
      // Fluted rotary selectors with an index mark.
      b.turn(x,-.045,.01,[[0,.036],[.005,.034],[.008,.031]],seal,rubber,24)
      b.turn(x,-.045,.017,[[0,.026],[.018,.026],[.024,.022]],ink,rubber,24)
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6
        const u=x+.025*Math.cos(a),v=-.045+.025*Math.sin(a)
        b.bar([u,v,.017],[u,v,.036],.0024,trim,powder,6)
      }
      const dx=i%2?.009:-.01
      b.bar([x,-.045,.042],[x+dx,-.028,.042],.0023,0xd4dfde,enamel)
    }else{
      b.bezel(x,-.046,.01,.063,.071,.01,.008,seal,rubber)
      b.bezel(x,-.046,.017,.051,.06,.012,.006,0x46525b,powder)
      b.bezel(x,-.055,.026,.048,.036,.008,.005,ink,rubber)
      b.box(x,-.029,.03,.021,.005,.003,0x87e7c2,i===4?automatic:i===8?ready:enamel)
      for(let j=0;j<3;j++)b.box(x,-.05-j*.007,.035,.034,.002,.001,trim,powder)
    }
  }
  b.mesh(material,g)
  decal(g,inscriptions(),[0,0,.0347],1840/1800,434/1800,0)
  return g
}

function drivingLever(root,deck,material) {
  const b=new Parts()
  const x=-.662
  b.bezel(x,0,.004,.218,.244,.011,.021,ink,rubber)
  b.bezel(x,0,.012,.201,.232,.009,.017,trim,powder)
  b.studs(x,0,.021,.173,.2)
  b.bezel(x,0,.02,.081,.212,.008,.017,seal,rubber)
  b.bezel(x,0,.026,.035,.206,.003,.01,0x040608,rubber)
  for(let i=-5;i<=5;i++){
    const u=i*.0175
    b.box(x+.056,u,.022,i===0?.025:.014,.003,.002,i<0?0xd29363:i===0?0xffdc82:0xf0f0dc,enamel)
  }
  b.mesh(material,deck)
  const handle=mount(root,x,-.464,-1.017)
  const lever=new Parts()
  for(let i=0;i<4;i++){
    const r=.041-.005*i,y=i*.011
    lever.bar([0,y,0],[0,y+.008,0],r,ink,rubber,20,r+.003)
    lever.bar([0,y+.008,0],[0,y+.012,0],r+.003,seal,rubber,20,r-.004)
  }
  lever.bar([0,.039,0],[0,.124,0],.019,alloy,steel,24)
  lever.bar([0,.105,0],[0,.148,0],.022,ink,rubber,20,.034)
  // Contoured palm grip, with a seam and a yellow acknowledgement button.
  const profile=[[-.094,.018],[-.088,.033],[-.077,.041],[-.053,.043],
    [-.03,.04],[.003,.037],[.035,.037],[.056,.042],[.065,.042],[.068,.038]]
  const rings=profile.map(([x,r])=>Array.from({length:24},(_,j)=>{
    const a=2*Math.PI*j/24
    return [x,.157+r*Math.cos(a),r*1.14*Math.sin(a)]
  }))
  lever.loft(rings,0x232e36,rubber)
  lever.fan(rings[0],ink,rubber)
  lever.fan(rings.at(-1),ink,rubber)
  for(const x of [-.071,-.065,.049])lever.bar([x,.157,0],[x+.003,.157,0],.044,ink,rubber,24)
  lever.bar([.068,.157,0],[.073,.157,0],.033,0x727d82,steel,24)
  lever.bar([.073,.157,0],[.078,.157,0],.03,seal,rubber,24)
  lever.bar([.078,.157,0],[.088,.157,0],.024,0xffc431,enamel,24,.021)
  lever.mesh(material,handle)
  return handle
}

function stopButton(deck,material) {
  const b=new Parts(),x=.684
  b.bezel(x,0,.005,.222,.237,.013,.02,ink,rubber)
  b.studs(x,0,.018,.193,.206)
  b.turn(x,.016,.018,[[0,.091],[.008,.091],[.013,.083]],seal,rubber,40)
  b.turn(x,.016,.029,[[0,.087],[.006,.088],[.012,.084]],0xf8c42a,enamel,48)
  b.turn(x,.016,.041,[[0,.052],[.01,.05],[.02,.04]],ink,rubber,32)
  b.turn(x,.016,.059,[[0,.036],[.038,.036],[.047,.063]],0x9b211b,enamel,32)
  b.turn(x,.016,.099,[[0,.061],[.007,.066],[.027,.065],[.034,.061],[.039,.044]],0xf53424,enamel,42)
  b.turn(x,.016,.137,[[0,.03],[.002,.027]],0xef3b2e,enamel,32)
  b.bezel(x,-.088,.018,.085,.014,.006,.004,0xff4d35,emergency)
  b.mesh(material,deck)
}

export function createCab(mat) {
  const group=new T.Group()
  const finish=cabMaterial(mat,group)
  const wipers=buildShell(group,finish.material)
  dashboard(group,finish.material)
  sideEquipment(group,finish.material)
  const updatePanels=instruments(group,finish.material)
  const deck=switchBank(group,finish.material)
  const lever=drivingLever(group,deck,finish.material)
  stopButton(deck,finish.material)
  function update(sim,cam) {
    const f=sim.track.frame(sim.s)
    group.position.set(...sim.track.at(sim.s+.15,0,2.16))
    group.rotation.set(Math.atan(sim.track.grade(sim.s))-.033,-f.a,0,'YXZ')
    lever.rotation.x=-Math.max(-1,Math.min(1,sim.acc/1.32))*.47
    finish.update(sim)
    updatePanels(sim)
    group.userData.wipersActive=wipers(sim)
  }
  return {group,update}
}

import * as T from 'three'
import { buildDesk } from './cab-desk.js'
import { Parts, mount, cabMaterial, ink, seal, trim, alloy, steel, rubber, enamel, powder } from './cab-parts.js'
import { buildShell } from './cab-shell.js'
import { instruments } from './cab-instruments.js'

function dashboard(root,material) {
  const b=new Parts()
  // The desk curls around both knees. The deep kick panel closes the area
  // between the bottom of the windscreen and the floor.
  const row=(y,z,bend)=>[-1.34,-1.19,-1.03,-.915,-.812,-.748,.748,.812,.915,1.03,1.19,1.34].map(x=>
    [x,y,z+bend*Math.min(1,Math.max(0,Math.abs(x)-.749)*2.1)**1.64-.19*Math.min(1,bend/.24)])
  b.loft([row(-1.75,-1.45,0),row(-.49,-1.665,0),row(-.456,-1.655,0),
    row(-.446,-1.636,0),row(-.446,-1.22,0),row(-.462,-1.11,.008),
    row(-.519,-.891,.193),row(-.576,-.72,.293),row(-.589,-.706,.296)],0x8c999f,powder,false)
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

export function createCab(mat,model) {
  const group=new T.Group()
  const finish=cabMaterial(mat,group)
  const wipers=buildShell(group,finish.material)
  dashboard(group,finish.material)
  sideEquipment(group,finish.material)
  const controls=[]
  const add=(parent,id,title,x,y,z,w,h)=>controls.push({parent,id,title,x,y,z,w,h})
  const desk=buildDesk(group,finish.material,add)
  const updatePanels=instruments(group,finish.material,desk.g,add,model)

  // Intersect in each panel's frame. Use the matrices from the last render:
  // World shifts the scene origin to the camera, then restores it after drawing.
  const caster=new T.Raycaster(),inverse=new T.Matrix4(),ray=new T.Ray()
  function pick(camera,x,y){
    caster.setFromCamera({x,y},camera)
    let hit,nearest=Infinity
    for(const c of controls){
      ray.copy(caster.ray).applyMatrix4(inverse.copy(c.parent.matrixWorld).invert())
      const t=(c.z-ray.origin.z)/ray.direction.z
      if(!(t>0&&t<nearest))continue
      if(Math.abs(ray.origin.x+ray.direction.x*t-c.x)>c.w/2||
        Math.abs(ray.origin.y+ray.direction.y*t-c.y)>c.h/2)continue
      nearest=t;hit=c
    }
    return hit
  }
  function update(sim) {
    const f=sim.track.frame(sim.s)
    group.position.set(...sim.track.at(sim.s+.15,0,2.16))
    group.rotation.set(Math.atan(sim.track.grade(sim.s))-.033,-f.a,0,'YXZ')
    desk.update(sim,group.userData.pressed)
    finish.update(sim)
    updatePanels(sim)
    group.userData.wipersActive=wipers(sim)
  }
  return {group,update,pick,controls}
}

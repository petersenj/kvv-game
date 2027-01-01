import {canvas,decal} from '../../rendering/geometry.js'
import {Parts,mount,ink,seal,trim,alloy,steel,rubber,enamel,powder,doors,ready,automatic,emergency,rain,leftLamp,rightLamp,hazardLamp} from './cab-parts.js'

// VBK Citylink, pages 16–17. The switch groups flank the speedometer.
// Dimensions are estimated from the photographs. Functions are game bindings.
const white=0xe6e1d3,red=0xe33023,green=0x16b78a,blue=0x1767b5,yellow=0xffc21b
const keys=[
  [-4,1,'bell','Glocke','Klingel (B)',blue],
  [-3,1,'mute','Ton','Ton umschalten (M)',red],
  [1,1,'blinkLeft','Blinker L','Blinker links (Komma)',yellow,leftLamp],
  [2,1,'hazard','Warnblinker','Warnblinker',red,hazardLamp],
  [3,1,'blinkRight','Blinker R','Blinker rechts (Punkt)',yellow,rightLamp],
  [4,1,'emergency','Notbremse','Notbremse (Leertaste)',red],
  [-4,0,'auto','Automatik','Autopilot (A)',yellow,automatic],
  [-3,0,'assist','Bremsassist.','Bremsassistent im Linienbetrieb',white],
  [1,0,'close','Schließen','Türen schließen',red,ready],
  [2,0,'open','Freigabe','Türen am Bahnsteig öffnen',green,doors],
  [3,0,'recover','Halt','Verpassten Halt korrigieren (R)',yellow],
  [4,0,'wiper','Wischer','Scheibenwischer: Automatik, Ein, Aus',ink,rain],
  [-4,-1,'reverse','Wenden','Führerstand wechseln (X)',red],
  [-3,-1,'high','Fernlicht','Fernlicht',blue],
  [-2,-1,'lamp','Pultlicht','Pultbeleuchtung',yellow],
  [-1,-1,'map','Fahrplan','Netzplan und Linienwahl (L)',yellow],
  [0,-1,'cruise','Dauerfahrt','Dauerfahrt in freier Fahrt (V)',white],
  [1,-1,'free','Freie Fahrt','Freie Fahrt (G)',white],
  [2,-1,'walk','Ausstieg','Bahnsteig erkunden (7)',white],
  [3,-1,'light','Tageszeit','Tag oder Nacht (N)',ink],
  [4,-1,'rain','Wetter','Regen umschalten (J)',ink]
]
const knob=id=>['light','rain','wiper'].includes(id)
const faces=keys.map(([col,row,id,label,title,color,mode])=>({
  x:col*.065,y:row*.078-.003,id,label,title,color,mode:mode??enamel
}))

function printFace(){
  return canvas(2048,942,(p,w,h)=>{
    const unit=w/.596
    p.translate(w/2,h/2)
    p.fillStyle='#f8f6e8'
    p.textAlign='center'
    p.font='600 35px Inter, sans-serif'
    for(const {x,y,label,id} of faces){
      const mushroom=id==='bell'||id==='emergency'
      p.fillText(label,(mushroom?x*1.03:x)*unit,(-y-(mushroom?.041:.026))*unit,unit*.06)
      if(knob(id))for(let i=-1;i<=1;i++){
        p.save();p.translate(x*unit,-y*unit);p.rotate(i*.79)
        p.fillRect(-3,-.025*unit,6,12);p.restore()
      }
    }
  })
}

function switchboard(g,material,add){
  const b=new Parts(),moving=[]
  b.bezel(0,0,-.013,.606,.28,.013,.008,0x15181c,powder)
  b.studs(0,0,.001,.594,.264,.0035)
  for(const key of faces){
    const {x,y,id,title,color,mode}=key
    const cap=mount(g,x,y,0),face=new Parts()
    b.turn(x,y,0,[[0,.026],[.003,.026],[.006,.024]],seal,rubber,28)
    b.turn(x,y,.005,[[0,.024],[.003,.023],[.004,.021]],0xc8c9bd,steel,28)
    b.turn(x,y,.008,[[0,.019],[.002,.019]],ink,rubber,28)
    let height=.016
    if(id==='emergency'||id==='bell'){
      const scale=id==='bell'?.78:1
      face.turn(0,0,.009,[[0,.016],[.024,.016],[.032,.029*scale],[.046,.029*scale],[.051,.026*scale],[.053,.019*scale]],color,enamel,36)
      face.turn(0,0,.062,[[0,.012],[.001,.011]],id==='bell'?0x3784d4:0xff6558,id==='bell'?enamel:emergency,24)
      height=.063
    }else if(knob(id)){
      face.turn(0,0,.009,[[0,.017],[.02,.017],[.022,.015]],ink,rubber,24)
      face.bezel(0,0,.026,.014,.042,.014,.005,0x2d3034,powder)
      face.box(0,.01,.0403,.0025,.018,.001,white,enamel)
      height=.041
    }else{
      face.turn(0,0,.009,[[0,.017],[.004,.017],[.006,.015],[.007,.012]],color,mode,28)
      if(id==='blinkLeft'||id==='blinkRight'){
        const s=id==='blinkLeft'?-1:1
        face.box(0,0,.0163,.019,.002,.001,ink,rubber)
        for(const n of [-1,1])face.bar([s*.009,0,.0165],[s*.002,n*.007,.0165],.0012,ink,rubber)
      }
      if(id==='hazard'){
        const corners=[[0,.009,.0165],[-.0088,-.006,.0165],[.0088,-.006,.0165]]
        corners.forEach((p,i)=>face.bar(p,corners[(i+1)%3],.0012,white,enamel))
      }
    }
    face.mesh(material,cap)
    add(g,id,title,x,y,height,.062,.066)
    moving.push({cap,id})
  }
  b.mesh(material,g)
  decal(g,printFace(),[0,0,.001],.596,.274,0)
  return (sim,pressed)=>{
    for(const {cap,id} of moving){
      if(knob(id)){
        const value=id==='wiper'?sim.wiper??0:(id==='light'?sim.night:sim.rain)?1:-1
        cap.rotation.z=-value*.79
      }
      cap.position.z=pressed===id||id==='emergency'&&sim.emergency?-.005:0
    }
  }
}

function controller(root,material,add){
  const x=-.492
  const base=mount(root,x,-.531,-.67,-1.47)
  const b=new Parts()
  b.bezel(0,-.055,-.52,.244,.494,.51,.018,0x778490,powder)
  b.bezel(0,0,-.012,.238,.38,.015,.012,0x24262a,powder)
  b.studs(0,0,.003,.205,.349,.006)
  b.bezel(-.018,0,.003,.048,.214,.004,.008,seal,rubber)
  b.bezel(-.018,0,.006,.029,.205,.003,.005,0x040608,rubber)
  b.bezel(0,-.219,-.009,.231,.125,.061,.027,ink,rubber)
  b.mesh(material,base)
  const plate=canvas(500,800,(p)=>{
    p.font='600 25px Inter';p.fillStyle='#eee'
    for(const [y,label] of [[225,'Fahren'],[400,'0'],[560,'Bremsen'],[605,'Gef. Br.']]){
      p.fillStyle=y>600?'#fb4535':'#f9f9ee'
      p.fillRect(277,y-3,35,5);p.fillText(label,326,y+8)
    }
  })
  decal(base,plate,[0,0,.005],.225,.36,0)
  const stick=mount(root,x-.018,-.526,-.67),lever=new Parts()
  lever.bar([0,-.01,0],[0,.088,0],.014,alloy,steel,20)
  lever.bar([0,.018,0],[0,.046,0],.023,ink,rubber,20,.016)
  const grip=mount(stick,0,.078,0,-Math.PI/2),handle=new Parts()
  handle.turn(0,0,0,[[0,.021],[.008,.026],[.061,.043],[.076,.046],[.083,.044],[.089,.036],[.091,.02]],0x1d2125,rubber,40)
  handle.turn(0,0,.09,[[0,.027],[.002,.025]],0x373a40,powder,36)
  handle.mesh(material,grip)
  lever.mesh(material,stick)
  add(stick,'lever','Fahrhebel ziehen: hoch zum Fahren, runter zum Bremsen',0,.12,0,.135,.17)
  add(base,'lever','Fahrhebel ziehen: hoch zum Fahren, runter zum Bremsen',0,0,.01,.217,.3)
  return sim=>{
    const power=sim.emergency?-1:sim.cabEffort??Math.max(-1,Math.min(1,sim.acc/1.32))
    stick.rotation.x=-power*.54
  }
}

export function buildDesk(root,material,add){
  // Separate console over the footwell with a projecting anti-glare hood.
  const g=mount(root,0,-.396,-.958,-.43)
  const b=new Parts()
  b.bezel(0,0,-.186,1.202,.296,.166,.019,0x77838a,powder,.008)
  b.bezel(0,0,-.025,1.182,.286,.011,.01,0x17191e,powder)
  b.bezel(0,.152,-.201,1.24,.018,.266,.008,0x9caab3,powder)
  b.bezel(0,.143,.05,1.221,.009,.014,.004,0x30353b,rubber)
  b.bezel(0,-.147,-.137,1.18,.022,.143,.008,trim,powder)
  b.bezel(0,-.16,-.14,1.177,.011,.115,.005,seal,rubber)
  for(const d of [-1,1]){
    b.bezel(d*.36,-.232,-.14,.043,.15,.076,.008,trim,powder)
    b.bezel(d*.36,-.218,-.065,.024,.098,.003,.003,0x646e75,steel)
    b.stud(d*.36,-.206,-.061,.005)
  }
  // Three line keys below the route screen, beside the driver's handrest.
  for(const [i,id,title] of [[-1,'left','Vorherige Weichenstellung (Q)'],[0,'points','Fahrweg wählen'],[1,'right','Nächste Weichenstellung (E)']]){
    const x=.437+i*.061
    b.turn(x,-.103,-.012,[[0,.025],[.01,.024],[.014,.022]],alloy,steel,28)
    b.turn(x,-.103,.002,[[0,.018],[.006,.017],[.007,.014]],0xe9e9d8,enamel,28)
    if(i===0)b.box(x,-.103,.01,.014,.003,.001,ink,rubber)
    else for(const n of [-1,1])b.bar([x+i*.004,-.103,.01],[x-i*.003,-.103+n*.008,.01],.0014,ink,rubber)
    add(g,id,title,x,-.103,.012,.057,.058)
  }
  b.mesh(material,g)
  const update=switchboard(g,material,add)
  const drive=controller(root,material,add)
  return {g,update(sim,pressed){update(sim,pressed);drive(sim)}}
}

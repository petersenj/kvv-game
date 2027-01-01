import * as T from 'three'
import { Batch, S } from '../../rendering/geometry.js'
import { addHbfClock, addHbfReliefs } from './hbf-building-clock.js'
import { addWings } from './hbf-building-wings.js'
import { addEntrance, addPavilionFriezes } from './hbf-building-entrance.js'
import { H, face, stone, slate, facadeMaterial, StationLabels } from './hbf-building-surfaces.js'

// City of Karlsruhe, Liegenschaftsamt, LoD2 (CC BY 4.0), buildings
// DEBWL51140001URp and DEBWL51140007x0w. OpenStreetMap contributors (ODbL),
// entrance nodes 2889922861–65, clock 2621119695 and roof way 174961662.
// The city model closes the porch with a solid wall. The OSM door positions
// put the true north gable 5.4 m behind the pair of projecting stone blocks.
const gableHeight=17.96,windowTop=9.85,windowBottom=4.46
const pitch=2.56,width=1.86,dial=1.65
const lead=0x9a8d7e,iron=0x4c4946

// Fine leadwork and the repeated square motif visible under each decorated
// strip. Set it back inside a deep reveal, especially visible from the tram.
function leadedLight({b,f},x){
  const y=(windowBottom+windowTop)/2,h=windowTop-windowBottom
  for(const s of [-1,1]){
    b.box(x+s*(width-.066)/2,y,-.211,.064,h,.14,iron)
    b.box(x,y+s*(h-.066)/2,-.211,width,.064,.14,iron)
  }
  face(f,x,y,-.222,width,h,0x26303c,H.leaded)
  for(const s of [-1,1]){
    for(const d of [.074,.147,.364,.612,.707,.799]){
      face(b,x+s*d,y,-.185,d<.2?.026:.014,h,lead)
    }
    b.box(x+s*.203,y,-.168,.032,h,.044,lead)
  }
  const step=h/6
  for(let i=0;i<6;i++){
    const v=windowTop-step*(i+.58)
    face(b,x,v,-.163,width,.027,lead)
    face(b,x,v+.38,-.16,width,.014,lead)
    face(b,x,v,-.136,.439,.439,lead)
    face(f,x,v,-.116,.367,.367,0x272d36,H.leaded)
    for(const s of [-1,1]){
      face(b,x+s*.203,v,-.109,.025,.441,0xcebda1)
      face(b,x,v+s*.204,-.108,.426,.027,0xcebda1)
      face(b,x+s*.717,v+step*.26,-.161,.33,.017,lead)
    }
  }
}

function gable(ctx){
  const {f,b,group,mat}=ctx
  const shoulder=10.05,elbow=gableHeight-shoulder*.51
  const wall=14.52,edge=8.39
  // The upper roof has a shallower pitch than the two shoulders.
  const roof=[[wall,edge],[shoulder,elbow],[0,gableHeight]]
  for(const s of [-1,1]){
    const a=2*pitch+width/2
    const outline=[[a,windowBottom],[wall,windowBottom],...roof,[0,windowTop],[a,windowTop]]
    // Split the L around the top of the glazing into convex surfaces.
    const at=(i,z=0)=>[s*outline[i][0],outline[i][1],z]
    f.quad(at(0),at(1),at(2),at(6),stone)
    f.fan([at(6),at(2),at(3),at(4),at(5)],stone)
    f.quad(at(1),at(1,-.38),at(2,-.38),at(2),stone)
    f.quad(at(0),at(6),at(6,-.36),at(0,-.36),0x9b866f)
    f.fan([at(2,-13),at(3,-13),at(4,-13),[0,edge,-13]],stone)
    for(let k=2;k<4;k++){
      f.quad(at(k,.102),at(k+1,.102),at(k+1,-13.02),at(k,-13.02),slate,H.roof)
      b.bar(at(k,.106),at(k+1,.106),.103,0x3e3734,S.matte,6)
      b.bar(at(k,.124),at(k+1,.124),.045,0x5b5048,S.matte,5)
    }
  }
  b.bar([0,gableHeight,.122],[0,gableHeight,-13.12],.095,0x433d38,S.matte,6)
  f.box(0,windowTop-.035,-.173,11.98,.07,.35,0x8e7962)
  for(let i=-2;i<=2;i++){
    leadedLight(ctx,i*pitch)
    if(i<2)f.box((i+.5)*pitch,(windowTop+windowBottom)/2,-.188,pitch-width,
      windowTop-windowBottom,.376,stone)
  }
  const first=f.attr.length
  addHbfClock(f,group,0,windowTop+3.1*dial,0,dial,mat.main)
  for(let i=first+3;i<f.attr.length;i+=4)f.attr[i]=H.carved
}

// Pack the most detailed relief last in the stone mesh. It can be omitted
// in the distant shadow map, behind the building and in wide views without
// another mesh or material. The clock and windows stay visible at all scales.
function finishFacade({f,mat,group}){
  const plain=f.idx.length,first=f.attr.length
  addHbfReliefs(f,0,pitch,width,windowTop,gableHeight,dial)
  for(let i=first+3;i<f.attr.length;i+=4)f.attr[i]=H.carved
  addPavilionFriezes(f)
  const mesh=f.mesh(facadeMaterial(mat),group)
  mesh.name='Mühlbacher Sandstein, Fenster und Dächer'
  mesh.onBeforeRender=(_,scene,camera,geometry)=>{
    const m=mesh.matrixWorld.elements,e=camera.matrixWorld.elements
    const x=e[12]-m[12],y=e[13]-m[13]-10,z=e[14]-m[14]
    // Projected half-height of the view at the clock, in metres.
    const scale=camera.projectionMatrix.elements[5]
    const dist2=camera.isOrthographicCamera?1:x*x+y*y+z*z
    const detail=x*m[8]+z*m[10]>-4 && dist2<(85*scale)**2
    geometry.setDrawRange(0,detail?geometry.index.count:plain)
  }
}

// Suppress just the measured shell and its low canopy in buildCityTile.
// The train shed and neighbouring railway buildings stay on the city tile.
export function suppressHbfBuilding({ix,iz,style,x,z}){
  if(ix!==0||iz!==5)return false
  return (style===10&&Math.abs(x-143.51)<.4&&Math.abs(z-1037.8)<.4)||
    (style===12&&Math.abs(x-132.32)<.4&&Math.abs(z-1002.42)<.4)
}

export function* hbfBuildingSteps(mat){
  const group=new T.Group()
  group.name='Karlsruhe Hbf · Empfangsgebäude Nord'
  // EPSG:25832 minus (456000,5428000), with north along the negative z axis.
  // The local origin is the centre door (OSM 2889922863). The long axis
  // follows the surveyed north gable of the city building model.
  group.position.set(137.197,11.3,1014.612)
  group.rotation.y=Math.atan2(-10.39,-27.38)
  group.userData.x=group.position.x
  group.userData.z=group.position.z
  const ctx={group,mat,b:new Batch(),f:new Batch(),glass:new Batch(),signs:new StationLabels()}
  for(const part of [addWings,gable,addEntrance,finishFacade]){
    part(ctx)
    yield
  }
  const frame=yield* ctx.b.meshSteps(mat.main,group)
  frame.name='Sprossen, Portale und Stahlbau'
  yield
  const glass=yield* ctx.glass.meshSteps(mat.glazing,group)
  glass.name='Glasdächer und Türen'
  ctx.signs.finish(group)
  return group
}

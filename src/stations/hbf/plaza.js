import * as T from 'three'
import { Batch,S,canvas } from '../../rendering/geometry.js'
import { makeSigns,poster,kiosk,stationClock,departureBoard } from '../../rendering/signage.js'
import { hasDeparted,scheduledDepartures,timetableTime } from '../../simulation/timetable.js'
import { linePaint } from '../../network/line-colors.js'
import { platformLines } from '../pole-lines.js'
import { complete } from '../../shared/steps.js'
import { crowdSteps,plannedDoorPositions } from '../../passengers/passengers.js'
import { plazaPeopleSteps } from './plaza-people.js'
import { plazaFlag } from './plaza-flag.js'
import { buildPlazaKvv } from './plaza-kvv.js'
import { makeTrain,getDoorOffsets,doorCentersFor } from '../../vehicles/train.js'
import { entrance } from '../../vehicles/vehicle-layout.js'
import { plazaOrigin,plazaSurvey,plazaYaw,localZ,toPlan } from './plaza-survey.js'
import { plazaSections,plazaRail,plazaKerb,plazaLevel,plazaSurface } from './plaza-platforms.js'
import { plazaPlatform } from './plaza-platform-geometry.js'
import { stationFrame } from '../station-geometry.js'
import { flatStopMarkers } from '../station.js'
import { stopBoardSources } from '../../simulation/boarding.js'
import { place } from '../../rendering/geometry.js'

// The four paved tram tracks run across the north forecourt. All dimensions
// here are metres in the same local axes as the OSM platform polygons.
const iron=0x465059,aluminium=0x9ca7a9,red=0xb6222f,ink=0x1f282d
const refs=[21,22,23,24]
const height=plazaKerb
const forecourt={id:'k89',name:'Hauptbahnhof Vorplatz',surface:true}
const services=new Map()
function mainServices(ref){
  if(services.has(ref))return services.get(ref)
  // The trams waiting at the other tracks show the most frequent service.
  const rows=scheduledDepartures(forecourt.id,{ref,time:-(8*60+12)*60,horizon:1439,limit:1000})
  const entries=new Map()
  for(const {line,target}of rows){
    const key=line+'/'+target
    if(!entries.has(key))entries.set(key,{line,target,runs:0})
    entries.get(key).runs++
  }
  const plate=[]
  for(const {line,target}of [...entries.values()].sort((a,b)=>b.runs-a.runs)){
    if(!plate.some(([id])=>id===line))plate.push([line,target])
    if(plate.length===4)break
  }
  services.set(ref,plate)
  return plate
}
const plateMat=mat=>new T.ShaderMaterial({
  uniforms:mat.uniforms,side:T.DoubleSide,vertexShader:mat.main.vertexShader,
  fragmentShader:mat.main.fragmentShader.replace('vec3 base=vT.rgb;',`
    vec3 base=vT.rgb;
    if(vT.w==13. && abs(vN.y)>.8){
      vec2 uv=vP.xz;
      float trams=step(-42.,uv.y)*step(uv.y,-17.2);
      vec2 cell=uv*mix(vec2(1.72,2.77),vec2(4.4,6.6),trams);
      cell.x+=.5*mod(floor(cell.y),2.);
      float grout=max(line(cell.x,.013),line(cell.y,.018));
      float lip=max(line(cell.x-.018,.012),line(cell.y-.022,.009));
      float grit=texture2D(uNoise,(floor(cell)+.5)/256.).b;
      float stain=texture2D(uNoise,uv*.007).b-.5;
      float joint=max(line(uv.x/5.5,.001),line(uv.y/4.,.0018));
      base*=.914+.18*grit-.44*grout+.12*lip-.19*joint+.094*stain;
    }
  `)
})
function runningWay(b,ref){
  const left=ref<=22?-119:-128,right=ref===24?34:113
  const p=(u,v,h)=>[u,h,localZ(ref,u)+v]
  const strip=(x,u,v,w,y,col,m)=>b.quad(p(x,v,y),p(u,v,y),p(u,w,y),p(x,w,y),col,m)
  for(let x=left;x<right;x+=2){
    const u=Math.min(right,x+2)
    for(const dir of [-1,1]){
      const r=.755*dir
      strip(x,u,r-.088,r+.088,.0625,0x262727,S.rubber)
      strip(x,u,r-.041,r+.041,.067,0x948f88,S.steel)
      strip(x,u,r-.027,r+.027,plazaRail,0xc9c7bc,S.steel)
      strip(x,u,r-.076*dir,r-.061*dir,.064,0x655f59,S.steel)
    }
    strip(x,u,-.015,.015,4.76,0x40392d,S.steel)
    b.quad(p(x,0,4.741),p(u,0,4.741),p(u,0,4.773),p(x,0,4.773),0x554435,S.steel)
  }
}
function plazaGround(b){
  const surface=(x0,x1,z0,z1,h0,h1,c)=>b.quad([x0,h0,z0],[x1,h0,z0],[x1,h1,z1],[x0,h1,z1],c,S.asphalt)
  surface(-122,113,-62,1.9,-.088,-.088,0xb7b2a5)
  surface(-130,116,-55,-46,-.086,.058,0x99978f)
  surface(-130,116,-46,-14,.058,.058,0x878483)
  surface(-130,116,-14,-9,.058,-.086,0x9e9c94)
  for(const u of [-100,-93,-3.6,4.5,26,34]){
    surface(u,u+.22,-46,-14,.06,.06,0xccc8b7)
  }
  for(const v of [-49.9,-11.2,-4.76]){
    if(v<-9 && v>-14)continue
    const y=v<-40?-.002:-.084
    for(let i=-99;i<90;i+=5){
      b.box(i,y,v,4.99,.022,.15,0x4c4941,S.steel)
      for(let j=0;j<15;j++)b.box(i-2.36+j*.333,y+.015,v,.026,.008,.154,0x282624)
    }
  }
  for(let i=0;i<=2;i++){
    const x=-2.77+i*3.1
    surface(x,x+.26,-57.2,-55,-.083,-.081,0xefe9dc)
    surface(x,x+.26,-9.1,-.77,-.083,-.083,0xefe9dc)
  }
}
function roof(b,glass,signs,poly,print){
  const x0=Math.min(...poly.map(p=>p[0])),x1=Math.max(...poly.map(p=>p[0]))
  const mid=(x0+x1)/2,w=x1-x0,z=poly.reduce((n,p)=>n+p[1],0)/poly.length
  const dir=z<-30?1:-1
  const count=Math.max(2,Math.round(w/2.5))
  const back=z-dir*.68
  const metal=0x485c5d
  b.box(mid,2.964,z,w+.14,.14,1.99,0x445652,S.steel)
  b.box(mid,3.051,z,w+.19,.051,2.07,0xd1d4c8,S.steel)
  b.box(mid,2.919,z+dir*.987,w+.18,.089,.056,0x47786a,S.steel)
  b.box(mid,2.892,z+dir*.5,w-.32,.044,.061,0xfffcdd,S.light)
  for(let j=0;j<=count;j++){
    const x=x0+j*w/count
    b.bar([x,height,back],[x,2.965,back],.047,metal,S.steel,7)
    b.box(x,height+.107,back,.18,.215,.165,0x6d7773,S.steel)
    b.bar([x,2.26,back],[x,2.904,z+dir*.63],.036,metal,S.steel)
    b.box(x,2.862,z,.083,.086,1.95,metal,S.steel)
    if(j===count)continue
    const l=w/count-.088,m=x+w/count/2
    if(j===0 && w>7){
      b.box(m,1.563,back,1.217,1.87,.13,0x394244,S.steel)
      signs.add(print,[m,1.569,back+dir*.07],1.143,1.762,dir>0?0:Math.PI)
    }else{
      glass.box(m,1.554,back,l,2.149,.017,0x85a4ab,S.window)
      for(const y of [1.223,1.282])b.box(m,y,back,l,.018,.027,0xe5e8e4)
      b.box(m,height+.48,z,l-.29,.069,.366,0x704b31)
      for(const d of [-1,1])b.box(m+d*l*.33,height+.235,z,.065,.47,.28,iron,S.steel)
    }
    b.box(m,2.62,back,l,.051,.041,aluminium,S.steel)
  }
}
function stopPlate(ref){
  return canvas(320,832,(g,w,h)=>{
    g.fillStyle='#be2631';g.beginPath();g.roundRect(0,0,w,h,149);g.fill()
    g.fillStyle='#f7f7f5';g.beginPath();g.roundRect(10,10,w-20,h-20,139);g.fill()
    for(const [color,r] of [['#f0c323',99],['#177047',88],['#ffd831',77]]){
      g.fillStyle=color;g.beginPath();g.arc(160,131,r,0,Math.PI*2);g.fill()
    }
    g.textAlign='center';g.fillStyle='#14693f';g.font='800 115px Inter';g.fillText('H',160,173)
    g.fillStyle='#1b202b';g.font='750 37px Inter';g.fillText('Hauptbahnhof',160,279,266)
    g.font='550 27px Inter';g.fillText('Vorplatz',160,314)
    g.font='720 42px Inter';g.fillText('Gleis '+ref,160,368)
    // The permanent plate lists the main lines. The LED screen beside it
    // follows the actual timetable minute.
    const rows=platformLines(forecourt.id,ref),pitch=Math.min(65,300/rows.length),scale=pitch/65
    for(const [i,[line,dest]] of rows.entries()){
      const y=398+pitch*i
      g.fillStyle='#828079';g.fillRect(20,y-5,280,2)
      const {fill,ink}=linePaint(line)
      g.fillStyle=fill;g.fillRect(19,y+scale,60,55*scale)
      g.fillStyle=ink;g.font=`750 ${31*Math.min(1,scale*1.2)}px Inter`;g.fillText(line,49,y+41*scale,57)
      g.fillStyle='#142434';g.font=`550 ${Math.min(25,31*scale*1.2)}px Inter`;g.fillText(dest,188,y+39*scale,202)
    }
    g.fillStyle='#142434';g.font='650 19px Inter';g.fillText('Karlsruher Verkehrsverbund',160,724,234)
    g.fillStyle='#bd1e28';g.font='900 italic 42px Inter';g.fillText('KVV',160,781)
  })
}
function fixtures(b,signs,ref,screen){
  const dir=ref>=23?-1:1
  const face=ref>=23?Math.PI/2:-Math.PI/2
  const u=ref<23?-10:-75
  const z=localZ(ref,u)+dir*2.35
  const sign=stopPlate(ref)
  // The pole is thicker than the plate and ends at its lower edge.
  b.bar([u,plazaLevel(ref,u),z],[u,1.793,z],.05,red,S.steel)
  for(const d of [-1,1])signs.add(sign,[u+d*.035,2.642,z],.656,1.705,d*Math.PI/2)
  // Gleis 21 has a narrow gap between the two surveyed shelter roofs.
  const colX=ref===21?-32.33:ref>=23?-71:-13,colZ=localZ(ref,colX)+dir*2.668
  const foot=plazaLevel(ref,colX)
  b.box(colX,(3.56+foot)/2,colZ,.119,3.56-foot,.132,iron,S.steel)
  b.box(colX,3.115,colZ,.19,.814,2.46,ink,S.rubber)
  for(const side of [-1,1])signs.add(screen,[colX+side*.1,3.112,colZ],2.373,.732,side*face*(ref>=23?1:-1))
  b.bar([u-dir*2.07,plazaLevel(ref,u-dir*2.07),z],[u-dir*2.07,1.35,z],.16,iron,S.steel,10)
  b.bar([u-dir*2.07,1.34,z],[u-dir*2.07,1.384,z],.176,red,S.steel,10)
}
function lamps(b){
  for(const x of [-92,-57,-24.4,11,45,75]){
    for(const z of [-48,-8]){
      b.box(x,3.74,z,.131,7.69,.13,0x76736b,S.steel)
      b.box(x,.387,z,.34,.92,.344,0x494942,S.steel)
      for(const dir of [-1,1]){
        b.bar([x,6.44,z],[x+dir*1.72,6.441,z],.042,iron,S.steel)
        b.bar([x,7.34,z],[x+dir*1.38,6.452,z],.022,iron,S.steel)
        b.bar([x+dir*1.33,6.16,z],[x+dir*1.33,6.474,z],.284,iron,S.steel,9,.087)
        b.bar([x+dir*1.33,6.12,z],[x+dir*1.33,6.17,z],.219,0xffe6c1,S.light)
      }
    }
    b.bar([x,5.46,-48],[x,5.46,-8],.018,ink,S.steel,4)
    for(const ref of refs){
      const z=localZ(ref,x)
      b.bar([x,4.764,z],[x,5.46,z],.013,iron,S.steel,4)
      b.box(x,4.843,z,.06,.05,.43,iron,S.steel)
    }
  }
}
// Distance along the direction of travel of the other trams at a stand:
// the stop positions on 21 and 22, the stopping boards on 23 and 24.
const waitingAt={21:-10.5,22:-7.7,23:81,24:81.1}
export function plazaCrowdLayout(track,stop){
  const ref=Number(stop.railRef),rows=plazaSections(ref)
  const {x,z}=track.frame(stop.pos)
  const [u]=toPlan([x,z])
  const maxZ=ref<=22?u-rows[0][0]:rows.at(-1)[0]-u
  // Up to the level section short of the front ramp.
  const minZ=3.5-(ref<=22?rows.at(-1)[0]-u:u-rows[0][0])
  return {minZ,maxZ,doorOffsets:getDoorOffsets,keepDoorsClear:true,...entrance(track.route),
    doorPositions:plannedDoorPositions(track,stop,getDoorOffsets),
    at:(x,dir)=>dir>0?2.12+(x-2.5)*.615:(ref===21||ref===24?-3.15:-6.18)+(x-3)*.51}
}
export const buildPlazaStop=(...args)=>complete(plazaSteps(...args))

export function* plazaSteps(track,stop,mat){
  const root=new T.Group(),b=new Batch(),glass=new Batch(),floor=new Batch()
  const signs=makeSigns(root),ref=Number(stop?.railRef||0)
  root.name='Karlsruhe Hbf · Bahnhofsvorplatz'
  root.userData.plaza=true
  root.position.set(plazaOrigin[0],11.5,plazaOrigin[1]);root.rotation.y=plazaYaw
  const pedestrians=yield* plazaPeopleSteps(mat)
  yield
  root.add(pedestrians,buildPlazaKvv(mat))
  yield
  plazaGround(floor)
  yield
  const screens=new Map()
  const updateBoards=sim=>{
    for(const r of refs){
      // When viewed from the mainline station there is no player on the
      // plaza. A different platform always uses its own KVV track number.
      const active=r===ref&&track
      const service=active?(sim?.service||track.route):null
      screens.set(r,departureBoard(service,false,screens.get(r),stop||forecourt,String(r),sim))
    }
  }
  updateBoards()
  yield
  for(const r of refs){
    runningWay(b,r)
    plazaPlatform(floor,b,r)
    fixtures(b,signs,r,screens.get(r))
    yield
  }
  const prints=[poster(stop,1),poster(stop,2)]
  yield
  for(const [i,poly] of plazaSurvey.roofs.entries()){
    roof(b,glass,signs,poly,prints[i%2])
    yield
  }
  lamps(b)
  const wave=plazaFlag(root,b,mat.main)
  const machine=kiosk()
  for(const [x,z,dir] of [[-23.84,-18.14,-1],[-62.13,-40.81,1]]){
    const h=plazaKerb+1.0035
    b.box(x,h,z,.87,2.007,.461,red,S.steel)
    signs.add(machine,[x,h,z+dir*.237],.82,1.941,dir>0?0:Math.PI)
  }
  const clock=stationClock()
  for(const [x,z] of [[-66,-41.8],[-15,-17.66]]){
    b.bar([x,height,z],[x,3.024,z],.052,iron,S.steel)
    b.bar([x-.104,2.97,z],[x+.104,2.97,z],.397,ink,S.steel,20)
    for(const d of [-1,1])signs.add(clock,[x+d*.108,2.97,z],.733,.733,d*Math.PI/2)
  }
  yield
  yield* floor.meshSteps(plateMat(mat),root)
  yield
  yield* b.meshSteps(mat.main,root)
  yield
  yield* glass.meshSteps(mat.glazing,root)
  signs.finish()
  yield
  let people
  if(track){
    const waiting=place(new T.Group(),track,stop.pos)
    const frame=stationFrame(track,stop,(x,z)=>{
      const f=track.frame(stop.pos-z)
      const [u,v]=toPlan([f.x+x*f.c,f.z+x*f.b])
      // Follow each landing all the way to the sill. The crowd blends the
      // last half-metre into the floor of the vehicle independently.
      const level=x>=0&&x<1.78?plazaLevel(ref,u):plazaSurface(u,v)
      return (level??.058)-.375
    })
    const doors=doorCentersFor(track.route)
    const markers=place(new T.Group(),track,stop.pos)
    markers.rotation.x=0
    // The paving of the square lies .058 m above the general track datum.
    flatStopMarkers(markers,track,stop,stopBoardSources(track,stop)?.ground,.066)
    root.updateMatrixWorld();root.attach(markers)
    people=yield* crowdSteps(waiting,mat,stop,doors,[],{...plazaCrowdLayout(track,stop),project:frame.project})
    root.updateMatrixWorld();root.attach(waiting)
  }
  const visits=[]
  for(const r of (ref===21||ref===24?[22,23]:[21,24])){
    const [id,dest]=mainServices(r)[0]||[r===21||r===24?'S':'E','Betriebsfahrt'],east=r<23
    const vehicle=makeTrain(mat,{id,destination:dest},true)
    root.add(vehicle.group)
    const approach={at:s=>[east?s:-s,0,localZ(r,east?s:-s)]}
    visits.push({vehicle,approach,east,r})
    yield
  }
  root.userData.cameraX=ref===21||ref===24?3.11:2.962
  // Both deck levels must be within the height range of the walking grid.
  root.userData.platformY=plazaKerb+.095
  let tick=-1,minute=-1,service,lineId,destination,departed=false
  root.userData.update=sim=>{
    people?.(sim)
    pedestrians.userData.update(sim)
    if(pedestrians.visible)wave(sim.time)
    const seconds=Math.floor(timetableTime(sim))
    if(seconds!==tick){tick=seconds;stationClock(tick,clock)}
    const passed=!!stop&&hasDeparted(sim,stop),now=Math.floor(seconds/60)
    if(now!==minute||service!==sim.service||lineId!==sim.lineId||destination!==sim.destination||passed!==departed){
      updateBoards(sim)
      minute=now;service=sim.service;lineId=sim.lineId;destination=sim.destination;departed=passed
    }
    for(const [i,visit] of visits.entries()){
      const {vehicle,east,approach,r}=visit
      const elapsed=sim.time+(i?26:4),cycle=Math.floor(elapsed/87)
      const offset=sim.timetableOffset??0
      if(cycle!==visit.cycle||offset!==visit.offset){
        const [row]=scheduledDepartures(forecourt.id,{ref:r,time:timetableTime(sim),limit:1})
        if(row)vehicle.setDestination(row.line,row.target)
        visit.cycle=cycle;visit.offset=offset
      }
      const t=elapsed%87-19
      const origin=waitingAt[r]
      const dx=t<0?-.44*t*t:t<17?0:.41*(t-17)**2
      const u=east?origin+dx:-origin-dx
      vehicle.group.visible=u>-112&&u<76&&(!stop||Math.abs(sim.s-stop.pos)<239)
      if(vehicle.group.visible)vehicle.move(approach,origin+dx,0)
    }
  }
  return root
}

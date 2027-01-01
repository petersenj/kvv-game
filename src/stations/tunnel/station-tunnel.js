import { S } from '../../rendering/geometry.js'
import { baySide,bayDepth,bayEnd,turnout } from '../../track/pyramid.js'
import { branchTrack } from '../../track/pyramid-track.js'
import { departureBoard } from '../../rendering/signage.js'
import { hallShell,platformShell } from './station-tunnel-shell.js'
import { lightRig,bayRig } from './station-tunnel-light.js'
import { staircase,lift } from './station-tunnel-access.js'
import { stationMotion } from './station-tunnel-motion.js'
import { platformDetails,wallLetters,directionPlate,display } from './station-tunnel-signs.js'
import { tunnelPlan,centre,half,floor,stone,wallStone,acoustic,bayStart,bayRear,bayNose,bayBounds,entranceStop } from './station-tunnel-plan.js'
export { hallStart,hallEnd } from './station-tunnel-plan.js'

// Marktplatz (Pyramide). The eastern face of the island is 55 cm high.
// The stub track drops 21 cm to keep the surface shared with track 4.
// The five high windows and the pierced dividing wall are visible from
// the through platforms. The buffer is at the north end in both directions.
function pyramidBay(scene,side){
  const {plan,b,glass,signs,letters,service,stop}=scene
  const {at,dir,wall}=side,{z}=plan
  const plate=directionPlate('5')
  const other=!stop.bay&&plan.forward>0
  const screen=departureBoard(service,other,null,stop,'5')
  scene.update=sim=>departureBoard(sim.service,other,screen,stop,'5',sim)
  const edge=side.bayEdge,r=baySide,end=16.86
  const x=at(r),start=bayStart
  const mid=z((start+bayEnd)*.5),len=bayEnd-start
  const deck=z((bayEnd+bayRear)*.5),deckLength=bayEnd-bayRear
  const room=z((half+bayRear)*.5),roomLength=half-bayRear
  const y=bayDepth
  const tan=0xe6e4de
  const cuts=[wall,wall+.5,edge]
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],c=cuts[i]
    b.box(at((a+c)*.5),.05,deck,c-a,.63,deckLength,0xaaa79e,wallStone)
    b.quad([at(a),floor,z(bayRear)],[at(c),floor,z(bayRear)],
      [at(c),floor,z(bayEnd)],[at(a),floor,z(bayEnd)],tan,stone)
  }
  b.box(at(edge-.75),floor+.005,deck,.309,.008,deckLength,0x45484b,S.tactile)
  b.box(at(edge),.109,deck,.034,.53,deckLength,0xcacbc7,wallStone)
  b.box(at((wall+end)*.5),5.766,room,end-wall+.25,.32,roomLength,0xe2e1dc,acoustic)
  b.box(at(end+.078),2.536,room,.166,6.43,roomLength,tan,wallStone)
  b.box(at(end-.465),-.073,room,.93,.302,roomLength,0x84827b,S.matte)
  for(let d=Math.ceil(bayRear);d<half;d++)b.box(at(end-.465),.076,z(d),.93,.007,.013,0x41403e)
  b.box(x,y-.252,deck,3.761,.24,deckLength,0x636260,S.ballast)
  // South of the platform the track curves towards the chamber. The ballast
  // fills the width between the dividing wall and the service walkway.
  b.box(at((wall+end-.93)*.5),y-.262,z((bayEnd+half)*.5),end-.93-wall,.24,half-bayEnd,0x636260,S.ballast)
  b.box(at(wall+.3),0,z((bayEnd+half)*.5),.64,.76,half-bayEnd,0xaaa79e,wallStone)
  b.box(at((wall+edge)*.5),-.3,z(bayEnd-.05),edge-wall,.2,.1,0xaaa79e,wallStone)
  b.box(at(end-.91),-.3,room,.04,.2,roomLength,0x84827b,S.matte)
  // Stop board for trains leaving the bay: with the cab here, even a coupled
  // train stands entirely between the buffer and the end of the platform.
  const post=at(r-1.86),face=(d,x,w,h,depth,color,m,rise=0)=>
    b.box(post+x,2.515+rise,z(entranceStop+2.21-d),w,h,depth,color,m)
  b.box(post,1.1,z(entranceStop+2.21),.064,2.7,.064,0x636e74,S.steel)
  face(0,0,.463,.476,.084,0x1a232f)
  face(.058,0,.388,.396,.019,0xf4f4ee,S.light)
  face(.076,0,.236,.064,.016,0x1a232f)
  for(const k of [-1,1])face(.076,k*.099,.054,.283,.019,0x1a232f)
  const place=(u,h,d)=>[at(u),h,z(d)]
  for(let d=bayEnd;d<half;d++){
    branchTrack(b,place,d,d+1,false,[])
    // Same height above the rails as the contact wire of the approach.
    const wire=q=>place(r*turnout(q),4.76+bayDepth*turnout(q),q)
    b.bar(wire(d),wire(d+1),.013,0x7d604b,S.steel,5)
  }
  for(const h of [.62,1.05])b.box(at((wall+edge-.9)*.5),floor+h,z(bayEnd-.12),edge-.9-wall,.045,.045,0x47535d,S.steel)
  for(let u=wall+.7;u<edge-.8;u+=1.2)b.box(at(u),floor+.53,z(bayEnd-.12),.05,1.06,.05,0x47535d,S.steel)
  for(let d=start+.318;d<bayEnd;d+=.66667){
    b.box(x,y-.092,z(d),2.526,.116,.239,0x797874,S.concrete)
    for(const s of [-1,1]){
      b.box(x+s*.753,y-.039,z(d),.328,.04,.176,0x303435,S.rubber)
      b.box(x+s*.634,y-.008,z(d),.061,.052,.098,0x887563,S.steel)
    }
  }
  for(const s of [-1,1]){
    const rail=x+s*.755
    b.box(rail,y-.026,mid,.137,.036,len,0x624b41,S.steel)
    b.box(rail,y+.006,mid,.052,.076,len,0x594740,S.steel)
    b.box(rail,y+.051,mid,.078,.031,len,0xa7aeb1,S.steel)
    b.box(rail,y+.068,mid,.042,.005,len,0xc0c6c6,S.steel)
    b.box(x+s*.71,y+.59,z(start),.153,1.016,.156,0x51565c,S.steel)
    b.bar([x+s*.71,y+.879,z(start)],[x+s*.71,y+.112,z(start-1.31)],.071,0x545e68,S.steel,6)
    b.box(x+s*.71,y+.857,z(start+.145),.303,.302,.173,0x13181b,S.rubber)
    b.bar([x+s*.736,y+1.079,z(start)],[x+s*.736,y+1.079,z(start+.107)],.062,0xff3f31,S.light,10)
  }
  b.box(x,y+.83,z(start),2.17,.23,.184,0x3e4547,S.paint)
  b.box(x,y+1.17,z(start),.56,.236,.093,0xbc3435)
  b.box(x,y+1.17,z(start+.061),.306,.051,.016,0xe3e6e3)
  b.box(x,4.55,mid,.025,.025,len,0x7d604b,S.steel)
  for(let d=start;d<bayEnd;d+=7){
    b.box(x,5.103,z(d),.024,1.118,.023,0x47535d,S.steel)
    b.box(x,4.614,z(d),.626,.043,.048,0x47535d,S.steel)
  }
  for(const d of [-34,-19,4,34]){
    signs.add(letters.map,[at(end-.029),2.618,z(d)],letters.w,letters.h,-dir*Math.PI/2)
  }
  for(const [d,r] of [[-19.96,8.068],[34.34,8.429]]){
    signs.add(letters.map,[at(r),2.618,z(d)],letters.w,letters.h,dir*Math.PI/2)
  }
  for(const d of [-18,3,32])display(b,signs,side,screen,plate,plan,d,r-2.88)
  b.box(at((end+wall)*.5),2.668,z(bayRear-.4),end-wall+.13,6.13,.8,tan,wallStone)
  // The separate approach from Ettlinger Tor meets this open portal at
  // d=53. Never span the track with a dark backdrop or a fake tunnel face.
  b.box(at((end+wall)*.5),5.417,z(half-.11),end-wall+.13,.765,.364,tan,S.wall)
  const gate=r*turnout(half),inside=gate-2.02,outside=gate+2.08
  b.box(at((wall+inside)*.5),2.511,z(half-.125),inside-wall,5.783,.364,tan,S.wall)
  b.box(at((end+outside)*.5),2.511,z(half-.125),end-outside,5.783,.364,tan,S.wall)
  for(const u of [inside-.07,outside+.07])b.box(at(u),1.24,z(half-.325),.069,.213,.043,0xf6d9a1,S.light)

  b.box(at(wall+.28),(plan.height+4.075)*.5,z(0),.56,plan.height-4.075,2*half,tan,acoustic)
  for(const d of [-13.9,-7.4,-.9,5.6,12.1,18.6]){
    b.box(at(wall),2.224,z(d),1.52,3.739,1.96,tan,wallStone)
    b.box(at(wall),.634,z(d),1.536,.062,1.99,0x9ca5a6,S.steel)
    side.obstacle(d,2.011,wall-.77)
  }
  for(let j=0;j<5;j++){
    const d=-10.65+j*6.5,v=z(d),u=at(wall)
    b.box(u,7.199,v,.189,1.69,2.808,0x373c3b,S.steel)
    b.box(at(wall-.103),7.199,v,.019,1.592,2.692,0x18272a,S.glass)
    const w=at(wall-.122)
    glass.quad([w,6.391,v-1.33],[w,6.391,v+1.33],[w,7.99,v+1.33],[w,7.99,v-1.33],0x526266,S.window)
  }
  for(const [a,c] of [[-53,-41],[-36,-31],[20.6,24],[42,53]]){
    const v=z((a+c)*.5)
    b.box(at(wall+.314),2.209,v,.63,3.746,c-a,tan,wallStone)
    if(c>bayRear)signs.add(letters.map,[at(wall+.65),2.614,v],Math.min(c-a-.45,letters.w),letters.h,dir*Math.PI/2)
  }
  bayRig(b,side,z,end)
  return {x,y,r,edge,start,dir,at,wall}
}

// The train's reference point lies 18.5 m beyond the hall centre in either
// direction. Passengers use their own local frame with positive x pointing
// towards the island. Turning the train round therefore swaps the door side
// without mirroring the building, the buffer or the other two platforms.
function boardingBay(plan,bay){
  const {x,y,r,edge,dir,at}=bay
  const nose=bayNose,side=-dir
  const wall=bay.wall+.76,outer=r-wall
  const stair=plan.sides.find(s=>s.bay).flights.find(a=>a.inside>wall)
  const bounds={
    edge:r-edge,outer,width:edge-wall,...bayBounds(plan.forward),
    access:[],columns:[],obstacles:[],clear:()=>true
  }
  if(stair){
    const d=plan.z(stair.d+stair.rise*stair.run*.5)-nose
    bounds.obstacles.push([d,stair.run*.5+.32,stair.inside+2.65-wall])
    bounds.access.push(plan.z(stair.d-stair.rise*1.45)-nose)
  }
  return {
    x,y,side,nose,
    markerX:x+side*1.71,markerZ:nose-2.21,
    // On the walkway side, as mapped (node 11374439501).
    signalX:at(r+1.42),signalZ:plan.z(48.1),arrival:dir===1,
    layout(frame,doorOffsets){
      return {single:true,bounds:()=>bounds,doorOffsets,floor:.63+y,
        project:(u,v,yaw=0)=>frame.project(x+side*u,nose+v,side===1?yaw:Math.PI-yaw)}
    }
  }
}

function platformCamera(plan,bay){
  const active=plan.sides.find(s=>s.profile.active)
  // A portrait camera looks a little farther back. Keep the whole sweep
  // clear of the glass lifts at Ettlinger Tor and the stairs at the buffer.
  const avoid=(distance,z)=>{
    const t=Math.max(0,Math.min(1,(10.6-Math.abs(distance-6.57-z))*.149))
    return t*t*(3-2*t)
  }
  if(bay)return distance=>bay.side*(3.61-(bay.arrival?1.34*avoid(distance+bay.nose,plan.z(-25)):0))
  return distance=>{
    let x=4.036
    for(const [d,r] of active.lifts){
      const overlap=x-r+1.478
      if(overlap>0)x-=overlap*avoid(distance,plan.z(d))
    }
    return x
  }
}

export function* tunnelSteps(track,stop,profiles,b,glass,signs,benches,shadow){
  const plan=tunnelPlan(track,stop,profiles)
  const scene={plan,b,glass,signs,benches,shadow,stop,letters:wallLetters(stop),service:track.route}
  hallShell(b,glass,plan)
  yield
  lightRig(b,plan)
  yield
  const motion=stationMotion(b.frame)
  let bay
  for(const side of plan.sides){
    // At Pyramide the two through tracks keep their own numbers while a
    // terminating S52 boards across the island on the third platform face.
    if(plan.id==='py')side.profile.ref=side.bay?'4':'3'
    platformShell(b,plan,side)
    yield
    if(side.bay){
      const siding=pyramidBay(scene,side)
      if(stop.bay)bay=boardingBay(plan,siding)
    }
    for(const flight of side.flights){
      staircase(b,glass,plan,side,flight,shadow,motion)
      yield
    }
    for(const position of side.lifts){
      lift(b,glass,plan,side,position,shadow,motion)
      yield
    }
  }
  return {
    add:(profile,art)=>platformDetails(scene,plan.sides.find(s=>s.profile===profile),art),
    bounds:dir=>plan.sides.find(s=>s.dir===dir).bounds,
    cameraX:platformCamera(plan,bay),
    // The platform camera stays between the rear wall and the train.
    cameraReach:bay?.arrival?distance=>distance+bay.nose-plan.z(bayRear)-.6:undefined,bay,update:scene.update,finish:motion.finish
  }
}

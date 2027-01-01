import * as T from 'three'
import { Batch } from '../../rendering/geometry.js'
import { sprintDoors } from '../vehicle-layout.js'
import { trainFollower } from '../train-running.js'
import { signalLamps } from '../train-lamps.js'
import { fitDriver } from '../train-driver.js'
import { passengerDisplay } from '../train-salon.js'
import { length, codeDisplay, wordmark } from './sprint-parts.js'
import { sprintShell } from './sprint-shell.js'
import { sprintRunning } from './sprint-running.js'
import { sprintSalon } from './sprint-salon.js'

// Original single-car train for free driving. Keep the public interface and
// the rigid-body transform identical to the rest of the player fleet.
export function createSprint(mat,service,traffic=false) {
  const group=new T.Group(),car=new T.Group(),cars=[car]
  car.name='Sprint 320'
  group.add(car)
  const b=new Batch(),glass=new Batch()
  const sign=codeDisplay(service),logo=wordmark()
  let line=service.id,destination=service.destination
  const info=traffic?null:passengerDisplay(service,true)
  const signals=signalLamps(mat)
  const wipe=sprintShell(car,b,glass,mat,sign.screen,logo,traffic,signals)
  const running=sprintRunning(car,b,mat,traffic)
  sprintSalon(car,b,glass,info?.panel,traffic)
  const driver=!traffic&&fitDriver(b,car,mat,'sprint')
  b.mesh(mat.main,car)
  glass.mesh(mat.glazing,car)
  const place=trainFollower(cars,[length],0)
  let bank=0,sway=0,nod=0,bounce=0,previous=0,wiper=0
  function move(track,pos,openness=0,x=0,reverse=false,platformSide=1,mask=-1){
    place(track,pos,x,reverse)
    bank=running.move(track,pos,openness,reverse,platformSide,mask)
  }
  function setDestination(code,dest){
    line=code;destination=dest
    sign.set(code,dest)
  }
  function updateDisplays(sim) {
    if(traffic)return
    driver(sim)
    const stopped=sim.doorMode!=='closed'
    info.update(stopped?sim.here:sim.next,line,stopped,destination,sim.platformSide)
    running.indicate(sim)
    const dt=Math.max(0,sim.time-previous),speed=sim.v||0,response=1-Math.exp(-dt*5.2)
    previous=sim.time
    sway+=(Math.tanh(bank*speed*speed*.32)-sway)*response
    nod+=(Math.tanh((sim.acc||0)*.6)-nod)*response
    bounce=Math.sin(sim.time*7.4)*.004*Math.min(1,speed/9)
    if(!sim.rain&&!wiper)return
    const cycle=1.83
    wiper=sim.rain?(wiper+dt)%cycle:Math.max(0,Math.min(wiper,cycle-wiper)-dt)
    wipe(.5-.5*Math.cos(Math.PI*2*wiper/cycle))
  }
  const eye=new T.Vector3(),look=new T.Vector3()
  function rideCamera(cam) {
    car.updateWorldMatrix(true,false)
    eye.set(.142+sway*.053,1.967+bounce,5.25+nod*.043)
    look.set(.148,1.696+.052*nod,11.38)
    cam.position.copy(eye.applyMatrix4(car.matrixWorld))
    cam.lookAt(look.applyMatrix4(car.matrixWorld))
    cam.rotateZ(.014*sway)
    cam.fov=cam.aspect<.82?83:69
  }
  return {group,cars,model:'Sprint 320',length,doorCenters:sprintDoors,
    move,updateDisplays,rideCamera,setDestination,signal:signals.signal}
}

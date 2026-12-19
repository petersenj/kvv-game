import { Group } from 'three'
import { smooth } from '../shared/math.js'
import { makeTrain } from './train.js'
import { regionalUnit } from './yard-trains-regio.js'
import { isYard,yardClearance,yardPlan } from './yard-trains-path.js'

// Pool the fleet for a whole drive. A station change repaints the LED boards
// without rebuilding a train. The scene owns all geometry, including idle sets.
export function buildYardTrains(mat){
  const root=new Group(),fleet=[]
  root.name='Regionalbahnen'
  let track,yards=[],clear,loaded
  function vehicle(type){
    const parked=fleet.find(q=>q.type===type&&!q.assigned)
    if(parked)return parked
    const n=fleet.filter(q=>q.type===type).length
    const train=type==='avg'?makeTrain(mat,{id:'S4',destination:'Karlsruhe',number:949+n},true):regionalUnit(mat,type,n)
    const slot={type,train}
    fleet.push(slot)
    root.add(train.group)
    return slot
  }
  function load(stop,sim){
    for(const slot of fleet)slot.assigned=false
    const old=root.userData.active
    loaded=stop
    root.userData.active=[]
    if(stop){
      clear??=yardClearance(track)
      const plan=yardPlan(track,stop,clear,old)
      const moving=plan.findIndex((q,i)=>q.travel>=24&&i>0)
      const arrival=moving>=0?moving:plan.findIndex(q=>q.travel>=24)
      for(const [i,offer] of plan.entries()){
        const {destination,code,ref,type}=offer
        const past=old.find(q=>q.stop===stop.id&&q.code===code&&q.ref===ref)
        const slot=vehicle(type),{train}=slot
        slot.assigned=true
        train.group.name=stop.name+' · Gleis '+ref+' · '+code+' '+destination
        train.setDestination(code,destination)
        // At a direct start on a platform keep the arriving cab in view.
        const near=Math.abs(stop.pos-sim.s)<85
        const initial=near?42:offer.travel
        const run=Math.min(offer.travel,past?.run??(i===arrival?initial:0))
        // A short easing curve lets a set waiting outside the platform roll
        // away and brake again. Peak longitudinal acceleration is .85 m/s².
        const duration=Math.sqrt(6*run/.85)
        const started=past?.started??(near?sim.time-.28*duration:undefined)
        const item={...offer,stop:stop.id,train,run,duration,started}
        root.userData.active.push(item)
      }
    }
    for(const slot of fleet)slot.train.group.visible=slot.assigned
  }
  root.userData.active=[]
  root.userData.update=sim=>{
    const changed=sim.track!==track
    if(changed){
      track=sim.track
      yards=track.route.stops.filter(s=>!s.virtual&&isYard(s)&&s.index>=(track.low??0)&&s.index<=(track.high??Infinity))
      clear=null
    }
    let nearest,distance=Infinity
    for(const stop of yards){
      const d=Math.abs(sim.s-stop.pos)
      if(d<distance){distance=d;nearest=stop}
    }
    // Begin well outside the far plane, retaining a fringe for reversals.
    if(distance>(loaded===nearest?705:636))nearest=undefined
    if(changed||loaded!==nearest)load(nearest,sim)
    for(const item of root.userData.active){
      const {train,path,head,run,duration}=item
      if(item.started==null&&distance<Math.max(108,sim.v*duration+24))item.started=sim.time
      const progress=item.started==null?0:smooth((sim.time-item.started)/(duration||1))
      const s=head-run*(1-progress)
      if(s===item.position)continue
      item.position=s
      train.move(path,s)
    }
  }
  return root
}

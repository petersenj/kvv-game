import { platformSide,exitSide,boardingEdge } from '../stations/regional/regional-platforms-data.js'
import { coupledVehicle,doorCentersFor,vehicleLength,vehicleMaxSpeed,rightSideOnly } from '../vehicles/vehicle-layout.js'
import { atPlatform,atStopBoard,pastPlatform,releaseAt,stopTarget,stopZone,doorDuration,dwell } from './boarding.js'
import { returnPath } from '../network/terminal-rails.js'
import { switchRail,reverseRail,growRail } from '../network/rail-drive.js'
import { initialRoute, chooseBranch, makeService, label } from '../network/network.js'
import { insideKarlsruhe } from '../world/karlsruhe-boundary.js'
import { nextNightTime,timeOfDay } from './timetable.js'
import { singleTrackWait } from './scheduled-traffic.js'
import { clamp } from '../shared/math.js'
import { Track } from '../track/track.js'
import { autopilotSignal, flashing, hazard } from './turn-signals.js'
import { makePlan, planStart, arrivalResult } from './driver-plan.js'

// Public entry point for headless simulations and survey tools.
export { Track, stopZone, doorDuration, dwell }
export { route, lines } from '../network/network.js'

export class Simulation {
  constructor(service = initialRoute(), free = false, arrivalLoop, arrivalOffset) {
    this.service = service
    this.track = new Track(service)
    this.current = service.first
    this.s = stopTarget(this.track,service.stops[this.current])
    // A return trip starts where the incoming train unloaded. The first
    // departure platform may be several hundred metres around the loop.
    this.boardingLoop=!!(arrivalLoop?.length&&this.current===0&&this.here.loop===arrivalLoop)
    if(this.boardingLoop){
      if(arrivalOffset!=null)this.s=this.here.pos+arrivalOffset
      this.s-=arrivalLoop.length
    }
    this.v = 0; this.acc = 0; this.time = 0; this.travel = 0
    const wrongSide=rightSideOnly(service)&&platformSide(this.track,this.here)<0
    this.doors = this.here.technical||this.boardingLoop||wrongSide ? 0 : 1
    this.doorMode = this.doors ? 'open' : 'closed'; this.dwell = 0
    this.free=free||!!service.rail; this.skipped=0; this.rain=false; this.night=false
    this.assist = true; this.auto = false; this.emergency = false
    this.finished = false; this.results = []; this.events = []
    this.legTime = 0; this.penalty = 0; this.autoWait = 1.5
    this.cue = ''; this.entered = false
    this.indicator=0; this.turnSignal=0; this.signalSince=0; this.slowing=false
    this.resetPlan()
    if(wrongSide&&!this.here.technical&&!this.boardingLoop)this.hint('Dieses Fahrzeug hat Türen nur rechts')
  }
  resetPlan(){
    this.plan=null
    this.planStart=planStart(this)
  }
  get schedule(){
    if(!this.planStart)return null
    return this.plan??=makePlan(this,this.planStart)
  }
  get scheduledEvent(){
    const rows=this.schedule
    if(!rows)return null
    const here=rows[this.current]
    if(here?.departure!=null&&here.departed==null)return here
    return this.next?rows[this.next.index]:here
  }
  get night(){return !!this._night}
  set night(value){
    value=!!value
    if(value===this._night)return
    this._night=value
    if(this.manualClock)return
    if(value)this.dayOffset=this.timetableOffset
    const day=this.dayOffset??0
    this.timetableOffset=value?nextNightTime(this.time+day)-this.time:day
  }
  setClock(clock){
    const time=timeOfDay(this.timetableTime,clock)
    if(time==null)return
    this.manualClock=true
    this.timetableOffset=time-this.time
  }
  get timetableTime(){return this.time+this.timetableOffset}
  // Signals and the timetable also need the block state while boarding,
  // and immediately after a clock change, before the next physics step.
  get counterWait(){return singleTrackWait(this)}
  get platformSide(){return platformSide(this.track,this.inZone?this.next:this.here)}
  get doorMask(){
    if(!this.doors)return -1
    if(rightSideOnly(this.service)&&this.platformSide<0)return 0
    if(this.lastDoorTrack!==this.track||this.lastDoorS!==this.s||this.lastDoorStop!==this.here){
      this.lastDoorTrack=this.track;this.lastDoorS=this.s;this.lastDoorStop=this.here
      const centers=doorCentersFor(this.service)
      this.released=releaseAt(this.track,this.here,this.s,centers,this.platformSide)
    }
    return this.released
  }
  get partialRelease(){
    return !!this.doors&&this.doorMask!==(1<<doorCentersFor(this.service).length)-1
  }
  get platformRef(){
    return this.platformRefAt(this.next||this.here)
  }
  platformRefAt(stop){
    if(stop.virtual)return ''
    return stop.railRef||boardingEdge(this.track,stop)?.ref||stop.platformCode
  }
  get switchInfo(){
    const b=this.service.branches.find(b=>b.pos>this.s+2 && b.pos<this.service.stops[this.track.high].pos)
    if(!b)return null
    return {...b,distance:b.pos-this.s}
  }

  setFree(value){
    if(!value&&this.service.sprint&&!this.service.rail&&!this.selectSprint(false))return
    const previousCall=this.next,wasFree=this.free
    this.free=value||!!this.service.rail;this.cruise=false
    if(wasFree!==this.free)this.resetPlan()
    // Changing to free driving half way through an express leg must not
    // turn the platforms already passed into missed calls.
    if(this.free){
      while(this.next?.nonstop&&pastPlatform(this.track,this.next,this.s))this.current++
    }
    if(this.entered&&previousCall!==this.next){
      this.entered=false
      this.emit('cancelAnnouncement')
    }
    this.auto=false
    this.cue=''
  }

  // Keep the front marker, time and already selected route. Never alter
  // a service held by the timetable or station preview.
  selectSprint(enabled){
    if((enabled&&!this.free)||this.v>0||!['closed','open'].includes(this.doorMode))return false
    const atStub=this.here.bay&&this.here.index===0
    const offset=atStub?this.s-stopTarget(this.track,this.here):0
    this.service={...this.service,sprint:!!enabled}
    this.track.route=this.service
    // At the buffer keep the rear fixed when changing train length.
    if(atStub)this.s=stopTarget(this.track,this.here)+Math.max(0,offset)
    this.lastDoorTrack=null
    this.cruise=this.auto=false
    return true
  }
  // Free driving runs as a special service. The underlying line stays with
  // the route, so vehicle and scheduled operation are unaffected.
  setSign(line,target){
    this.customLine=line.toUpperCase().replace(/[^A-Z0-9ÄÖÜ-]/g,'').slice(0,4)
    this.customTarget=target.trim().replace(/\s+/g,' ').slice(0,40)
  }
  get lineId(){
    if(!this.free)return this.service.id
    return this.customLine||(this.service.rail?this.service.id:'E')
  }
  get destination(){return (this.free&&this.customTarget)||this.service.destination}
  get maxSpeed(){
    if(this.free)return this.service.sprint?320:160
    return vehicleMaxSpeed(this.service)
  }

  switch(turn) {
    if(this.finished)return
    const b=this.switchInfo
    if(!b)return this.hint('Keine weitere Weiche','Im Stand mit X wenden')
    if(!this.free)return this.hint('Zum Stellen der Weiche Freie Fahrt mit G aktivieren')
    if(this.service.rail){
      this.setRoute(switchRail(this.service,b,turn),b.pos)
      this.emit('points',this.service.branches.find(n=>n.run===b.run))
      return
    }
    this.setRoute(chooseBranch(this.service,b,turn),b.pos)
    this.emit('points',this.service.branches.find(n=>n.stationIndex===b.stationIndex&&n.kind===b.kind))
  }

  // The driver's switch: -1 left, 1 right or both with `hazard`. The same
  // position again cancels it.
  indicate(side){
    this.indicator=this.indicator===side?0:side
    this.updateSignal()
  }
  updateSignal(){
    const side=this.indicator||(this.auto?autopilotSignal(this):0)
    if(side===this.turnSignal)return
    this.turnSignal=side
    this.signalSince=this.time
  }
  // The side whose lamps are lit at this moment of the flashing cycle.
  get turnLit(){
    return this.turnSignal&&!this.finished&&flashing(this.time,this.signalSince)?this.turnSignal:0
  }
  // A standing train is held by its brakes.
  get braking(){return !this.v||this.slowing}

  setRoute(service,from){
    // Left and right change places in the other cab. Hazard lights stay on.
    if(from===-Infinity&&this.indicator!==hazard)this.indicator=0
    const changed=this.service!==service
    if(this.service.sprint)service={...service,sprint:true}
    this.service=service
    this.track=new Track(service,this.track,from,this.current)
    if(changed)this.resetPlan()
    this.lastDoorTrack=this.lastDoorStop=null
    this.entered=false
    this.emit('route',from)
  }

  reverse(roll=false,overrun=0) {
    if(this.finished)return
    // A long platform can still reach the doors after departure. Reversing
    // then must keep the train on the leg back to that stop.
    const near=this.service.stops.find(s=>atStopBoard(s,this.s,this.free,this.track))||
      ((this.doors||!this.next)&&atPlatform(this.here,this.s,this.free,this.track)?this.here:null)||
      (!this.next&&this.here?.bay&&Math.abs(this.s-this.here.pos)<40?this.here:null)
    const turnaround=this.service.turnaround&&near?.index===this.service.stops.length-1
    if(!this.free&&!turnaround)return this.hint('Zum Wenden Freie Fahrt mit G aktivieren')
    if(this.v && !roll)return this.hint('Zum Führerstandswechsel anhalten')
    if(this.doorMode==='closing'||this.doorMode==='opening')return this.hint('Türvorgang abwarten')
    const service=this.service
    if(service.rail){
      const back=reverseRail(service,this.s,near)
      this.current=0;this.s=back.stops[0].pos
      this.cruise=this.auto=false
      this.legTime=0;this.penalty=0;this.cue=''
      this.setRoute(back,-Infinity)
      this.hint('Führerstand gewechselt',back.destination)
      return
    }
    // The way back can differ, as at the Turmberg loop, where only departures
    // serve Karl-Weysser-Straße. A train standing on the one-way part itself
    // has no other rail and returns along the same stops.
    const terminal=near?.index===service.stops.length-1
    let ids=returnPath(service.ids,service.key)
    // A diversion may visit a stop twice. Match the same occurrence
    // on the reversed trip, including the surrounding calls if it differs.
    const match=index=>{
      const expected=ids.length-1-index,id=service.ids[index]
      if(ids[expected]===id)return expected
      const exact=ids.findIndex((q,i)=>q===id&&ids[i+1]===service.ids[index-1]&&ids[i-1]===service.ids[index+1])
      return exact>=0?exact:ids.indexOf(id)
    }
    let first=terminal?0:match(near?.index??this.next.index)
    if(!near&&ids[first+1]!==this.here.id)first=ids.findIndex((id,i)=>id===this.next.id&&ids[i+1]===this.here.id)
    if(!terminal&&(first<0||first>=ids.length-1)){
      ids=service.ids.slice().reverse()
      first=near?ids.length-1-near.index:ids.length-2-this.current
    }
    if(near?.index===0)return this.hint('Streckenanfang','Anderes Ziel im Netzplan wählen')
    if(!roll&&!turnaround)this.setFree(true)
    const selected={}
    for(const stop of service.stops){
      if(stop.railRef&&stop.id!=='k89'&&(service.selected[stop.index]||
        near===stop&&(near.loop||near.bay||near.turnback||turnaround))){
        // A one-way loop may serve an extra stop in the reverse itinerary.
        // Keep the ref on the same station, never on that extra stop.
        const target=match(stop.index)
        if(target>=0)selected[target]=stop.railRef
      }
    }
    const patterns=near?.loop&&first===0?[near.pattern]:[]
    const back=makeService(ids,service.key,first,!service.reverse,selected,patterns,service.vehicle)
    const progress=near?0:clamp((this.next.pos-this.s)/(this.next.pos-this.here.pos),0,1)
    const turnOffset=near?near.pos-this.s:0
    this.current=first
    this.s=back.stops[first].pos+progress*back.legs[first].metres
    if(turnaround)this.s+=vehicleLength(service)+turnOffset-overrun
    else if(near?.bay&&first===0)this.s+=turnOffset+vehicleLength(service)-37
    // At a turning loop the front stays at the same physical point. Some
    // termini have a separate boarding stop beyond the arrival platform.
    const loop=near?.loop&&first===0&&back.stops[0].loop===near.loop
    if(loop){
      // Translate the physical position, including an early/late stop, rather
      // than snapping to the (possibly different) outbound H board.
      this.s=back.stops[0].pos-near.loop.length+(roll?overrun:-turnOffset)
      if(near.loop.length&&this.doorMode==='open')this.toggleDoors()
    }
    // Free driving continues without a new Simulation, so make the second
    // call at the boarding platform here as well. A train that rolls through the
    // terminus does not call at either platform.
    this.boardingLoop=!roll&&!!(loop&&near.loop.length)
    this.legTime=0;this.penalty=0
    this.setRoute(back,-Infinity)
    if(near&&!loop&&!turnaround&&!near.bay&&!near.turnback&&!roll)this.s=this.stopTarget(this.here)
    this.hint(loop?'Wendeschleife':'Richtungswechsel',this.service.destination)
  }

  changeEnds(){
    if(!this.here.turnback || !this.next || this.track.low===this.current)return
    this.s=this.here.pos
    this.setRoute(this.service,-Infinity)
    this.hint(this.here.name,'Führerstand gewechselt')
  }

  pass() {
    if(this.boardingLoop){this.boardingLoop=false;this.entered=false;this.legTime=0;return}
    this.current++
    this.skipped++
    this.legTime=0;this.entered=false;this.penalty=0;this.cue=''
    this.emit('pass',this.here.name)
    this.changeEnds()
    if(!this.next) {
      const target=stopTarget(this.track,this.here)
      const overrun=this.s-this.here.pos
      this.s=target
      this.reverse(true,overrun)
    }
  }

  get here() { return this.service.stops[this.current] }
  call(offset=1){
    const stops=this.service.stops
    if(this.boardingLoop&&offset>0)offset--
    if(this.free||!offset)return stops[this.current+offset]
    let i=this.current
    const d=Math.sign(offset)
    while(offset){
      do i+=d
      while(stops[i]?.nonstop)
      offset-=d
    }
    return stops[i]
  }
  get next() { return this.call() }
  hasDeparted(stop){
    const call=this.service.stops[stop.index]
    if(call?.id===stop.id)stop=call
    // The leg starts with the first movement after boarding. Reopening the
    // doors restores the service even if the train moved along the platform.
    if(stop===this.here&&this.legTime>0&&this.doorMode==='closed')return true
    return pastPlatform(this.track,stop,this.s)
  }
  stopTarget(stop) { return stopTarget(this.track,stop) }
  get remaining() { return this.next ? this.stopTarget(this.next) - this.s : 0 }
  get speed() { return this.v * 3.6 }
  get limit() { return this.track.speeds.at(this.s).limit }
  get limitEstimated() { return this.track.speeds.at(this.s).estimated }
  get nextLimit() { return this.track.speeds.nextChange(this.s,Math.max(350,this.v**2/1.7+60)) }
  get inZone() { return this.v===0 && atPlatform(this.next,this.s,this.free,this.track) }
  get missed() { return !this.free && pastPlatform(this.track,this.next,this.s) }
  get done() { return this.free?this.current-this.service.first:this.results.length }
  get average() { return Math.round(this.results.reduce((n,r) => n + r.score,0) / Math.max(1,this.results.length)) }
  hint(message,hint='') { this.emit('hint',message,{hint}) }
  emit(type, detail, extra) { this.events.push({ type,detail,...extra }) }

  arrive(error = Math.abs(this.remaining)) {
    if(this.boardingLoop){
      this.boardingLoop=false
      const origin=this.schedule?.[this.current]
      if(origin)origin.actual=Math.floor(this.time)
      this.dwell=dwell;this.entered=false;this.legTime=0;this.penalty=0
      return
    }
    this.results.push(arrivalResult(this,error))
    this.current=this.next.index; this.legTime = 0; this.penalty = 0
    const siding=this.here.id==='special:leichtsand-siding'&&!this.free
    this.dwell = this.here.technical&&!siding ? 0 : dwell; this.entered = false
    this.emit('arrival', this.results.at(-1))
    this.changeEnds()
    if (this.here.technical && !this.next) {
      if (this.free||this.service.turnaround) this.reverse(true)
      else this.finish()
    }
  }

  toggleDoors() {
    if (this.finished) return
    if (this.doorMode === 'open') {
      if (this.dwell > 0) return this.hint('Fahrgastwechsel läuft')
      if (!this.next) { this.finish(); return }
      this.doorMode = 'closing'; this.emit('close')
    } else if (this.doorMode === 'closed') {
      if (this.v > 0) return this.hint('Zum Öffnen anhalten')
      if (this.inZone) {
        if (this.next.technical) return this.arrive()
        if(rightSideOnly(this.service)&&this.platformSide<0){
          this.auto=false
          return this.hint('Dieses Fahrzeug hat Türen nur rechts')
        }
        const error = Math.abs(this.remaining)
        if(!releaseAt(this.track,this.next,this.s,doorCentersFor(this.service),this.platformSide)){
          if(this.free)return this.hint('Keine Tür am Bahnsteig','Näher ans H-Schild fahren')
          this.s=stopTarget(this.track,this.next)
          this.hint('Halteposition am kurzen Bahnsteig ausgerichtet')
        }
        this.arrive(error)
      } else if (!atPlatform(this.here,this.s,this.free,this.track)) {
        return this.hint(this.missed ? 'Haltepunkt verpasst' : 'Türen nur am Bahnsteig öffnen', this.missed ? 'Mit R korrigieren' : '')
      } else if (this.here.technical) return this.hint('Betriebshalt','Türen bleiben geschlossen')
      else if(rightSideOnly(this.service)&&this.platformSide<0)return this.hint('Dieses Fahrzeug hat Türen nur rechts')
      else if(this.free&&!releaseAt(this.track,this.here,this.s,doorCentersFor(this.service),this.platformSide))
        return this.hint('Keine Tür am Bahnsteig')
      this.doorMode = 'opening'; this.emit('open')
    }
  }

  recover() {
    if (!this.missed || this.finished) return
    this.s = stopTarget(this.track,this.next); this.v = 0; this.acc = 0
    this.emergency = false; this.penalty += 35
    this.hint(this.next.technical?'Betriebshalt erreicht':'Haltepunkt korrigiert',this.next.technical?'':'Türen öffnen')
  }

  finish() {
    if (this.finished) return
    this.finished = true; this.auto = false; this.emit('finish')
  }

  activateEmergency(){
    this.auto=this.cruise=false
    if(this.v>0&&!this.emergency){
      this.emergency=true
      this.penalty+=8
      this.emit('emergency')
    }
  }

  step(dt, input = {}) {
    if (this.finished) return
    this.time += dt
    if (input.brake || input.power || input.emergency) this.auto = false
    this.updateSignal()
    if (this.doorMode !== 'closed') {
      this.acc = 0
      if (this.doorMode === 'opening') {
        this.doors = Math.min(1,this.doors + dt/doorDuration)
        if (this.doors >= 1) this.doorMode = 'open'
      } else if (this.doorMode === 'closing') {
        this.doors = Math.max(0,this.doors - dt/doorDuration)
        if (this.doors <= 0) {
          this.doorMode = 'closed'; this.emit('ready')
        }
      } else {
        this.dwell = Math.max(0,this.dwell - dt)
        this.autoWait = Math.max(0,this.autoWait - dt)
        if (this.dwell === 0 && !this.next) { if(this.free)this.reverse();else this.finish() }
        else if (!this.dwell&&(this.auto&&!this.autoWait||this.free&&this.cruise)){
          const departure=this.schedule?.[this.current]?.departure
          if(departure==null||this.time+doorDuration>=departure)this.toggleDoors()
        }
      }
      return
    }

    // A scheduled operating stop has no door cycle to count down its dwell.
    if(this.here.technical&&this.dwell>0){
      this.dwell=this.free||this.v ? 0 : Math.max(0,this.dwell-dt)
      if(this.dwell){
        this.cue='Betriebshalt '+Math.ceil(this.dwell)+' s'
        return
      }
    }

    if(this.service.rail?.open&&this.service.end-this.s<850){
      this.setRoute(growRail(this.service),this.service.end-8)
    }
    if (this.free && pastPlatform(this.track,this.next,this.s)) {this.pass();return}
    if (this.auto && this.missed) this.recover()
    if (this.inZone && this.next.technical && (!this.auto || this.remaining < .8)) {
      this.arrive(); return
    }
    if (this.auto && this.inZone && this.remaining < .8) {
      this.toggleDoors(); return
    }
    const wait=this.counterWait
    if(wait){
      this.cue='Gegenverkehr '+wait+' s'
      this.acc=0
      // Move only deadlines delayed by enforced waiting. An early driver
      // still has to wait for the original scheduled departure.
      const second=Math.floor(this.time)
      const last=Math.floor(this.time-dt)
      if(second>last&&second>this.schedule?.[this.current]?.departure){
        const row=this.schedule[this.current]
        const delay=second-Math.max(row.departure,last)
        row.departure+=delay
        for(const row of this.schedule.slice(this.current+1)){
          if(!row)continue
          row.arrival+=delay
          if(row.departure!=null)row.departure+=delay
        }
      }
      return
    }
    const rem = this.remaining, kmh = this.speed, assisted = (this.assist && !this.free) || this.auto
    const missed=this.missed
    const safeSpeed = Math.sqrt(1.86*Math.max(0,rem-.08))
    const sprint=this.free&&this.service.sprint
    const drag = .035 + this.v*this.v*(sprint?.000077:.00018) + this.track.grade(this.s)*9.81
    // A held key requests full effort. A dragged controller supplies 0…1.
    const traction=this.free&&input.power?(sprint?3.18-this.v*.018:1.94-this.v*.0135)
      :Math.max(.58,1.35-this.v*.03)
    let demand=traction*(input.power||this.auto||0)-drag
    if (!this.v && !input.power && !this.auto) demand = 0
    this.cue = ''
    if (assisted) {
      const target=this.track.speeds.target(this.s,this.maxSpeed,this.s+rem)
      demand = Math.min(demand,(target-this.v)*1.8)
      if (safeSpeed <= this.v + .85 && !missed) {
        demand = Math.min(demand, (safeSpeed - this.v) * 2.8 - Math.min(.9,this.v*2))
        if (this.v > 0) this.cue = 'Bremsassistent'
      } else if (target < Math.min(this.limit,this.maxSpeed)/3.6 && this.v > target-.4) {
        this.cue = 'Bremsassistent'
      }
    } else if(!this.free) {
      if (kmh > this.limit + 1) this.penalty = Math.min(30,this.penalty + dt * 1.5)
      if (rem < this.v * this.v / 2.15 + this.v * 1.5 && this.v > .5) this.cue = 'Jetzt bremsen'
    }
    if (input.brake) {
      const brake=(sprint?-3.2:this.free?-2.25:-1.32)*input.brake
      if(brake<=demand){demand=brake;this.cue=''}
    }
    const railEnd=this.service.rail&&!this.service.rail.open?this.service.end-this.s:Infinity
    if(railEnd<this.v*this.v/3.5+this.v*1.6+3){
      const target=Math.sqrt(3.2*Math.max(0,railEnd-.22))
      demand=Math.min(demand,(target-this.v)*2.7)
      this.cue=railEnd<.6?'Gleisende, mit X wenden':'Gleisende'
    }
    if (input.emergency) this.activateEmergency()
    if (this.emergency || input.emergency || missed) demand = this.free?-4.6:-2.35
    // Rolling resistance and gradients alone do not light the brake lamps. The
    // two thresholds keep them steady while the autopilot holds its speed.
    this.slowing=input.brake>0||this.emergency||demand< -drag-(this.slowing?.05:.2)
    const jerk = (this.emergency || missed ? 8 : 2.6) * dt
    this.acc = clamp(this.acc + clamp(demand - this.acc, -jerk, jerk), this.free?-4.6:-2.35, sprint?3.22:this.free?2.45:1.45)
    const v0 = this.v
    this.v = clamp(this.v + this.acc*dt,0,Math.max(v0,this.maxSpeed/3.6))
    if (assisted && rem <= .16 && this.v < .65) this.v = 0
    if (this.v < .035 && this.acc <= 0) this.v = 0
    if (this.v === 0) { this.acc = 0; this.emergency = false }
    const ds = (this.v + v0) * dt / 2
    if(ds>0&&!v0&&this.planStart&&!this.boardingLoop){
      const row=this.schedule?.[this.current]
      if(row&&row.departed==null)row.departed=Math.floor(this.time)
    }
    const point=this.service.branches.find(b=>b.pos>this.s && b.pos<=this.s+ds)
    if(point)this.emit('switch',point.target)
    this.s += ds; this.travel += ds
    if(railEnd<=ds+.25){
      this.travel+=this.service.end-this.s
      this.s=this.service.end
      this.v=this.acc=0
      this.auto=this.cruise=this.emergency=false
      this.cue='Gleisende, mit X wenden'
      return
    }
    // A coupled train already stands two metres before the buffer.
    const spare=this.next?.bay&&coupledVehicle(this.service)?1.5:16
    if(this.next?.bay&&this.remaining < -spare){
      this.s=stopTarget(this.track,this.next)+spare;this.v=0;this.acc=0
    }
    if(this.free && pastPlatform(this.track,this.next,this.s)){this.pass();return}
    if (ds > 0 || this.legTime > 0) this.legTime += dt
    if (rem < 180 && !this.entered) {
      const stop=this.next
      if(!stop||stop.virtual)return
      const terminal=!stop.technical&&stop.index===this.service.stops.length-1
      // While moving, this.platformSide still belongs to the previous stop.
      const side=stop.technical?0:exitSide(this.track,stop)
      const exit=side<0?'Ausstieg links':''
      this.entered=true
      this.emit('announce',label(stop),{exit,terminal,next:!insideKarlsruhe(stop)})
    }
  }
}

import { platformSide,exitSide,boardingEdge } from './regional-platforms-data.js'
import { doorCentersFor,vehicleLength,regionalVehicle } from './vehicle-layout.js'
import { atPlatform,releaseAt,stopZone } from './boarding.js'
export { stopZone }
import { corridor, rampLevel } from './alignment.js'
import { cityProfile } from './tunnel-grade.js'
import { trackElevation } from './gradients.js'
import { SpeedProfile } from './speeds.js'
import { returnPath } from './terminal-rails.js'
import { assignBay } from './pyramid.js'
import { railGrid,switchRail,reverseRail,growRail } from './rail-drive.js'
import { initialRoute, chooseBranch, makeService, stopName } from './network.js'
import { insideKarlsruhe } from './karlsruhe-boundary.js'
import { nextNightTime } from './timetable.js'
export { route, lines } from './network.js'
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const smooth = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t))
export const label = s => s.virtual?s.name:stopName(s.id)

// Trains and structures use the same metre-indexed projected alignment.
export class Track {
  constructor(service,old,from,active=service.first) {
    this.route=service
    this.tube=cityProfile(service)
    Object.assign(this,service.rail?railGrid(service,old,from):corridor(service,old,from,active))
    const bay=service.stops.find(s=>s.bay)
    if(bay)assignBay(this,bay)
    this.opposite={at:s=>this.at(s,-2*this.railOffset(s))}
    this.speeds=new SpeedProfile(this)
  }
  leg(s){
    const stops=this.route.stops
    let lo=0,hi=stops.length-1
    while(hi-lo>1){
      const m=(lo+hi)>>1
      if(stops[m].pos<=s)lo=m
      else hi=m
    }
    return lo
  }
  railOffset(s){
    const k=clamp(s+600,0,this.spacing.length-1.001),i=Math.floor(k)
    return .5*(this.spacing[i]+(this.spacing[i+1]-this.spacing[i])*(k-i))
  }
  singleAt(s){return this.railOffset(s)<1.307}
  // Normalised portal position for lighting, culling and the tunnel shell.
  // Use height() or frame().y for the physical position.
  level(s){
    for(const ramp of this.route.ramps){
      if(s<=ramp.start)return ramp.down?11.5:0
      if(s<ramp.end)return rampLevel(ramp,s)
    }
    return this.route.stops.at(-1).surface?11.5:0
  }
  height(s){
    return this.tube?.(s)??(11.5+trackElevation(this,s))
  }
  grade(s){return (this.height(s+1)-this.height(s-1))*.5}
  frame(s) {
    const k=clamp(s+600,0,this.yaw.length-1.001), i=Math.floor(k),t=k-i
    const read=arr=>arr[i]+(arr[i+1]-arr[i])*t
    const delta=this.yaw[i+1]-this.yaw[i]
    const a=this.yaw[i]+Math.atan2(Math.sin(delta),Math.cos(delta))*t
    const c=Math.cos(a),b=Math.sin(a)
    const offset=this.railOffset(s),level=this.level(s)
    const y=this.height(s)
    return {x:read(this.east)+offset*c,z:read(this.north)+offset*b,y,level,a,c,b,offset}
  }
  at(s,x=0,y=0) {
    const f=this.frame(s)
    return [f.x+x*f.c,f.y+y,f.z+x*f.b]
  }
}

export const doorDuration = 1.15
export const dwell = 3.5

function runningBudget(track,from,stop,cap){
  const tunnel=track.route.curves.some(c=>c.leg===from.index&&c.underground)
  const scheduled=(stop.pos-from.pos)/14+(tunnel?25:17)
  return Math.ceil(Math.max(scheduled,track.speeds.runningTime(from.pos,stop.pos,cap)+2))
}

// Keep deadlines in simulation seconds. Changing daylight moves the clock
// and all displayed times together, without changing a driver's score.
function makePlan(sim,start){
  const {service,maxSpeed}=sim
  const rows=[]
  let track=sim.track,from=start.stop
  let departure=start.time
  if(start.midway)from={...from,pos:start.pos}
  else rows[from.index]={stop:from,departure}
  for(const stop of service.stops.slice(from.index+1)){
    if(stop.nonstop)continue
    if(stop.index>track.high)track=new Track(service,null,undefined,from.index)
    const arrival=departure+runningBudget(track,from,stop,maxSpeed)
    const wait=stop.technical?(stop.id==='special:leichtsand-siding'?Math.ceil(dwell):0):10
    departure=arrival+wait
    rows[stop.index]={stop,arrival,departure:stop===service.stops.at(-1)?null:departure}
    from=stop
  }
  return rows
}

export class Simulation {
  constructor(service = initialRoute(), free = false, arrivalLoop) {
    this.service = service
    this.track = new Track(service)
    this.current = service.first
    this.s = service.stops[this.current].pos
    // A return trip starts where the incoming train unloaded. The first
    // departure platform may be several hundred metres around the loop.
    this.boardingLoop=!!(arrivalLoop?.length&&this.current===0&&this.here.loop===arrivalLoop)
    if(this.boardingLoop)this.s-=arrivalLoop.length
    this.v = 0; this.acc = 0; this.time = 0; this.travel = 0
    this.doors = this.here.technical||this.boardingLoop ? 0 : 1
    this.doorMode = this.doors ? 'open' : 'closed'; this.dwell = 0
    this.free=free||!!service.rail; this.skipped=0; this.rain=false; this.night=false
    this.assist = true; this.auto = false; this.emergency = false
    this.finished = false; this.results = []; this.events = []
    this.legTime = 0; this.penalty = 0; this.autoWait = 1.5
    this.cue = ''; this.entered = false
    this.resetPlan()
  }
  resetPlan(){
    this.plan=null
    const midway=this.v>0||this.s>this.here.pos+stopZone
    this.planStart=this.free||this.boardingLoop?null:{
      stop:this.here,pos:this.s,midway,time:Math.ceil(this.time)+(midway||this.here.technical?0:10)
    }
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
    this.timetableOffset=value?nextNightTime(this.time)-this.time:0
  }
  get timetableTime(){return this.time+this.timetableOffset}
  get platformSide(){return platformSide(this.track,this.inZone?this.next:this.here)}
  get doorMask(){
    if(!this.doors)return -1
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
    const stop=this.next||this.here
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
      while(this.next?.nonstop&&this.next.pos+stopZone<this.s)this.current++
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
    this.service={...this.service,sprint:!!enabled}
    this.track.route=this.service
    this.lastDoorTrack=null
    this.cruise=this.auto=false
    return true
  }
  get maxSpeed(){
    if(this.free)return this.service.sprint?320:160
    // GT6-70D/N and NET 2012 are both rated for 80 km/h (KIT, table 3.1).
    return regionalVehicle(this.service)?100:80
  }

  switch(turn) {
    if(this.finished)return
    const b=this.switchInfo
    if(!b)return this.emit('hint','Keine weitere Weiche · X zum Wenden im Stand')
    if(!this.free)return this.emit('hint','Zum Stellen der Weiche Freie Fahrt mit G aktivieren')
    if(this.service.rail){
      this.setRoute(switchRail(this.service,b,turn),b.pos)
      this.emit('points',this.service.branches.find(n=>n.run===b.run))
      return
    }
    this.setRoute(chooseBranch(this.service,b,turn),b.pos)
    this.emit('points',this.service.branches.find(n=>n.stationIndex===b.stationIndex&&n.kind===b.kind))
  }

  setRoute(service,from){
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
    const near=this.service.stops.find(s=>atPlatform(s,this.s,this.free))
    const turnaround=this.service.turnaround&&near?.index===this.service.stops.length-1
    if(!this.free&&!turnaround)return this.emit('hint','Zum Wenden Freie Fahrt mit G aktivieren')
    if(this.v && !roll)return this.emit('hint','Zum Führerstandswechsel anhalten')
    if(this.doorMode==='closing'||this.doorMode==='opening')return this.emit('hint','Türvorgang abwarten')
    const service=this.service
    if(service.rail){
      const back=reverseRail(service,this.s,near)
      this.current=0;this.s=back.stops[0].pos
      this.cruise=this.auto=false
      this.legTime=0;this.penalty=0;this.cue=''
      this.setRoute(back,-Infinity)
      this.emit('hint','Führerstand gewechselt · '+back.destination)
      return
    }
    const ids=near?.index===service.stops.length-1?returnPath(service.ids,service.key):service.ids.slice().reverse()
    if(near?.index===0)return this.emit('hint','Streckenanfang · Anderes Ziel im Netzplan wählen')
    const first=near?near.index===service.stops.length-1?0:ids.length-1-near.index:ids.length-2-this.current
    if(!roll&&!turnaround)this.setFree(true)
    const selected={}
    for(const stop of service.stops){
      if(stop.railRef&&stop.id!=='k89'&&(near===stop||service.selected[stop.index])&&stop.index!==near?.index+1){
        // A one-way loop may serve an extra stop in the reverse itinerary.
        // Keep the ref on the same station, never on that extra stop.
        const i=ids.length-1-stop.index
        const target=ids[i]===stop.id?i:ids.indexOf(stop.id)
        if(target>=0)selected[target]=stop.railRef
      }
    }
    const patterns=near?.loop&&first===0?[near.pattern]:[]
    const back=makeService(ids,service.key,first,!service.reverse,selected,patterns,service.vehicle)
    const progress=near?0:clamp(this.remaining/(this.next.pos-this.here.pos),0,1)
    const turnOffset=near?near.pos-this.s:0
    this.current=first
    this.s=back.stops[first].pos+progress*back.legs[first].metres
    if(turnaround)this.s+=vehicleLength(service)+turnOffset-overrun
    // At a turning loop the front stays at the same physical point. Some
    // termini have a separate boarding stop beyond the arrival platform.
    const loop=near?.loop&&first===0&&back.stops[0].loop===near.loop
    if(loop){
      this.s=back.stops[0].pos+overrun-near.loop.length
      if(near.loop.length&&this.doorMode==='open')this.toggleDoors()
    }
    this.legTime=0;this.penalty=0
    this.setRoute(back,-Infinity)
    this.emit('hint',(loop?'Wendeschleife':'Richtungswechsel')+' · '+this.service.destination)
  }

  changeEnds(){
    if(!this.here.turnback || !this.next || this.track.low===this.current)return
    this.s=this.here.pos
    this.setRoute(this.service,-Infinity)
    this.emit('hint',this.here.name+' · Führerstand gewechselt')
  }

  pass() {
    if(this.boardingLoop){this.boardingLoop=false;this.entered=false;this.legTime=0;return}
    this.current++
    this.skipped++
    this.legTime=0;this.entered=false;this.penalty=0;this.cue=''
    this.emit('pass',this.here.name)
    this.changeEnds()
    if(!this.next) {
      const overrun=this.s-this.here.pos
      this.s=this.here.pos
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
  get remaining() { return this.next ? this.next.pos - this.s : 0 }
  get speed() { return this.v * 3.6 }
  get limit() { return this.track.speeds.at(this.s).limit }
  get limitEstimated() { return this.track.speeds.at(this.s).estimated }
  get nextLimit() { return this.track.speeds.nextChange(this.s,Math.max(350,this.v**2/1.7+60)) }
  get inZone() { return this.v===0 && atPlatform(this.next,this.s,this.free) }
  get missed() { return !this.free && !!this.next && this.remaining < -stopZone }
  get done() { return this.free?this.current-this.service.first:this.results.length }
  get average() { return Math.round(this.results.reduce((n,r) => n + r.score,0) / Math.max(1,this.results.length)) }
  emit(type, detail, extra) { this.events.push({ type,detail,...extra }) }

  arrive(error = Math.abs(this.remaining)) {
    if(this.boardingLoop){
      this.boardingLoop=false
      this.resetPlan()
      this.dwell=dwell;this.entered=false;this.legTime=0;this.penalty=0
      return
    }
    const row=this.schedule?.[this.next.index]
    if(row)row.actual=Math.floor(this.time)
    const delay=row?row.actual-row.arrival:
      Math.round(this.legTime-runningBudget(this.track,this.here,this.next,this.maxSpeed))
    const score = Math.max(0, Math.round(100 - error * 6 - Math.max(0, delay - 4) * .8 - this.penalty))
    this.results.push({ name:label(this.next), error, score, delay, planned:row?.arrival })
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
      if (this.dwell > 0) return this.emit('hint','Fahrgastwechsel läuft')
      if (!this.next) { this.finish(); return }
      this.doorMode = 'closing'; this.emit('close')
    } else if (this.doorMode === 'closed') {
      if (this.v > 0) return this.emit('hint','Zum Öffnen anhalten')
      if (this.inZone) {
        if (this.next.technical) return this.arrive()
        const error = Math.abs(this.remaining)
        if(!releaseAt(this.track,this.next,this.s,doorCentersFor(this.service),this.platformSide)){
          if(this.free)return this.emit('hint','Keine Tür am Bahnsteig · Näher ans H-Schild fahren')
          this.s=this.next.pos
          this.emit('hint','Halteposition am kurzen Bahnsteig ausgerichtet')
        }
        this.arrive(error)
      } else if (!atPlatform(this.here,this.s,this.free)) {
        return this.emit('hint', this.missed ? 'Haltepunkt verpasst · R zum Korrigieren' : 'Türen nur am Bahnsteig öffnen')
      } else if (this.here.technical) return this.emit('hint','Betriebshalt · Türen bleiben geschlossen')
      else if(this.free&&!releaseAt(this.track,this.here,this.s,doorCentersFor(this.service),this.platformSide))
        return this.emit('hint','Keine Tür am Bahnsteig')
      this.doorMode = 'opening'; this.emit('open')
    }
  }

  recover() {
    if (!this.missed || this.finished) return
    this.s = this.next.pos; this.v = 0; this.acc = 0
    this.emergency = false; this.penalty += 35
    this.emit('hint',this.next.technical?'Betriebshalt erreicht':'Haltepunkt korrigiert · Türen öffnen')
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
        this.cue='Betriebshalt · '+Math.ceil(this.dwell)+' s'
        return
      }
    }

    if(this.service.rail?.open&&this.service.end-this.s<850){
      this.setRoute(growRail(this.service),this.service.end-8)
    }
    if (this.free && this.remaining < -stopZone) {this.pass();return}
    if (this.auto && this.missed) this.recover()
    if (this.inZone && this.next.technical && (!this.auto || this.remaining < .8)) {
      this.arrive(); return
    }
    if (this.auto && this.inZone && this.remaining < .8) {
      this.toggleDoors(); return
    }
    const rem = this.remaining, kmh = this.speed, assisted = (this.assist && !this.free) || this.auto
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
      if (safeSpeed <= this.v + .85 && rem > -stopZone) {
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
      this.cue=railEnd<.6?'Gleisende · X zum Wenden':'Gleisende'
    }
    if (input.emergency) this.activateEmergency()
    if (this.emergency || input.emergency || this.missed) demand = this.free?-4.6:-2.35
    const jerk = (this.emergency || this.missed ? 8 : 2.6) * dt
    this.acc = clamp(this.acc + clamp(demand - this.acc, -jerk, jerk), this.free?-4.6:-2.35, sprint?3.22:this.free?2.45:1.45)
    const v0 = this.v
    this.v = clamp(this.v + this.acc*dt,0,Math.max(v0,this.maxSpeed/3.6))
    if (assisted && rem <= .16 && this.v < .65) this.v = 0
    if (this.v < .035 && this.acc <= 0) this.v = 0
    if (this.v === 0) { this.acc = 0; this.emergency = false }
    const ds = (this.v + v0) * dt / 2
    if(ds>0&&!v0&&this.planStart){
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
      this.cue='Gleisende · X zum Wenden'
      return
    }
    if(this.next?.bay&&this.remaining < -16){
      this.s=this.next.pos+16;this.v=0;this.acc=0
    }
    if(this.free && this.remaining < -stopZone){this.pass();return}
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

import clips from '../data/announcements.json' with {type:'json'}
import {decodeBase64} from '../shared/packed-data.js'

// Web builds fetch a single static pack only when a local voice fails.
// The self-contained HTML already has the clips. Decode just this call.
let clipRequest
function localClips(){
  if(typeof clips!=='string')return clips
  return clipRequest??=fetch(clips).then(r=>r.json()).catch(error=>{
    clipRequest=null
    throw error
  })
}

import { clamp, smooth } from '../shared/math.js'
import { doorDuration } from './boarding.js'
import { lineTunnel } from '../world/tunnels/line-tunnels-path.js'

const randomSample = () => Math.random()*2 - 1

// Faint, overlapping bursts of voiced sound behind the platform ventilation.
// Each has a different pitch, pulse width and position. There are no words.
function murmur(buffer) {
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
  const rate = buffer.sampleRate
  for (let n=0; n<12; n++) {
    const pitch = 103+Math.random()*114, pan = randomSample()*.72
    let i = Math.floor(Math.random()*left.length), phase = 0
    const end = i+left.length-.3*rate
    while (i<end) {
      const length = Math.floor(rate*(.067+Math.random()*.21))
      const width = .24+Math.random()*.23, glide = randomSample()*.13
      const step = pitch*(1+randomSample()*.083)/rate
      for (let j=0; j<length; j++,i++) {
        const u = j/length
        phase += step*(1+glide*u)
        if (phase>=1) phase--
        if (phase<width) {
          const x = 2*phase/width-1
          const pulse = .9*x*(1-Math.abs(x))*u*(1-u)
          const k = i%left.length
          left[k] += pulse*(1-pan)
          right[k] += pulse*(1+pan)
        }
      }
      if (Math.random()<.25) i += Math.floor(rate*(.16+Math.random()*.87))
    }
  }
}

// The slow swells and individual drops also run when the scene is stationary.
function texture(ctx, kind) {
  const rain = kind === 'rain', city = kind === 'city', wash = city || kind==='crowd'
  const rate = wash ? 16000 : Math.min(48000,ctx.sampleRate)
  const buffer = ctx.createBuffer(2, Math.round(rate*(wash ? 11 : 5.3)), rate)
  const left = buffer.getChannelData(0)
  for (let ch=0; ch<buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch)
    const decay = Math.exp(-1/(.003*rate))
    let level = wash ? .58 : 0, target = 0, next = 0
    for (let i=0; i<data.length; i++) {
      if (rain) {
        level *= decay
        if (Math.random() < 77/rate) level += Math.random()**3 * 1.4
        data[i] = randomSample()*(.22+level)
      } else if (wash) {
        if (i >= next) {
          target = .25+Math.random()*.75
          next = i+rate*(.12+Math.random()*.85)*(city ? 3 : 1)
        }
        level += (target-level)*(city ? .00015 : .0005)
        data[i] = randomSample()*level
      } else {
        // Part of the wheel and wind noise reaches both ears through the cab.
        data[i] = ch ? .57*left[i]+.82*randomSample() : randomSample()
      }
    }
  }
  if (kind==='crowd') murmur(buffer)
  return buffer
}

// A diffuse, stereo tail. Normalize its energy explicitly so the wet level
// stays consistent across sample rates. Short wall reflections are mixed apart.
function impulse(ctx) {
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(2, Math.round(rate*1.45), rate)
  for (let ch=0; ch<2; ch++) {
    const data = buffer.getChannelData(ch)
    let energy = 0
    for (let i=Math.round((.025+ch*.008)*rate); i<data.length; i++) {
      data[i] = randomSample()*Math.exp(-4.9*i/rate)
      energy += data[i]**2
    }
    const scale = 1/Math.sqrt(energy)
    for (let i=0; i<data.length; i++) data[i] *= scale
  }
  return buffer
}

function mix(voice, hz, volume, t, fade=.065) {
  if (voice.hz !== hz && volume > 0) {
    voice.tone.setTargetAtTime(hz,t,voice.volume ? fade : .008)
    voice.hz = hz
  }
  if (voice.volume !== volume) {
    voice.gain.setTargetAtTime(volume,t,fade)
    voice.volume = volume
  }
}

export class Sound {
  enabled = true
  announcements = true
  paused = false
  bellReady = 0
  shots = new Set()
  spoken = new Set()
  announcementId = 0

  get quiet() { return !this.enabled || this.paused || globalThis.document?.hidden }

  wake() {
    if (!this.quiet && (this.ctx.state==='suspended' || this.ctx.state==='interrupted')) {
      this.ctx.resume().catch(()=>{})
    }
  }

  init() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!this.enabled || !Audio) return
    if (this.ctx) return this.wake()
    const ctx = this.ctx = new Audio()
    const master = this.master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 8
    limiter.ratio.value = 6
    limiter.attack.value = .004
    limiter.release.value = .18
    limiter.connect(master)

    const bus = this.bus = ctx.createBiquadFilter()
    bus.type = 'highpass'
    bus.frequency.value = 31
    const cabin = ctx.createBiquadFilter()
    cabin.frequency.value = 4350
    cabin.Q.value = -3
    bus.connect(cabin).connect(limiter)
    const walls = ctx.createBiquadFilter()
    walls.frequency.value = 2900
    walls.Q.value = -3
    bus.connect(walls)
    const stereo = ctx.createChannelMerger(2)
    for (const [channel, delay] of [.014,.023].entries()) {
      const tap = ctx.createDelay(.05)
      tap.delayTime.value = delay
      walls.connect(tap)
      tap.connect(stereo,0,channel)
    }
    const hall = ctx.createConvolver()
    hall.normalize = false
    hall.buffer = impulse(ctx)
    walls.connect(hall)
    this.early = ctx.createGain()
    this.tail = ctx.createGain()
    this.early.gain.value = this.tail.gain.value = 0
    stereo.connect(this.early).connect(limiter)
    hall.connect(this.tail).connect(limiter)

    this.buffers = {
      noise:texture(ctx,'noise'), rain:texture(ctx,'rain'),
      crowd:texture(ctx,'crowd'), city:texture(ctx,'city')
    }
    this.vent = this.source('noise',157,.85)
    this.platform = this.source('crowd',560,.87)
    this.street = this.source('city',255,.63)
    this.drops = this.source('rain',2350,.76)
    this.roll = this.source('noise',83,.83)
    this.rail = this.source('noise',280,1.08)
    this.air = this.source('noise',910,.69)
    this.drive = this.source('triangle',34)
    this.motor = this.source('sine',68)
    this.whine = this.source('sine',470)
    this.sideband = this.source('sine',540)
    this.brake = this.source('noise',1590,1.25)
    this.flange = this.source('noise',1130,11)
    this.squeal = this.source('sine',1130)
    this.opposite = ctx.createStereoPanner()
    this.passGain = ctx.createGain()
    this.opposite.connect(this.passGain).connect(bus)
    this.passingRoll = this.source('noise',180,.68,this.opposite)
    this.passingAir = this.source('noise',1070,.81,this.opposite)
    this.passingMotor = this.source('sine',277,1,this.opposite)

    globalThis.document?.addEventListener('visibilitychange',()=>this.sync())
    this.sync()
  }

  source(type, freq, q=1.2, output=this.bus, start=this.ctx.currentTime) {
    const ctx = this.ctx, gain = ctx.createGain()
    gain.gain.value = 0
    gain.connect(output)
    let source, tone
    if (this.buffers[type]) {
      source = ctx.createBufferSource()
      source.buffer = this.buffers[type]
      source.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      tone = filter.frequency
      tone.value = freq
      source.connect(filter).connect(gain)
      source.start(start,Math.random()*source.buffer.duration)
    } else {
      source = ctx.createOscillator()
      source.type = type
      tone = source.frequency
      tone.value = freq
      source.connect(gain)
      source.start(start)
    }
    return {source, tone, gain:gain.gain, hz:freq, volume:0}
  }

  play(type, freq, vol, time, delay=0, end=freq, attack=.012, hold=0) {
    if (!this.ctx || this.quiet) return
    const t = this.ctx.currentTime + delay
    const {source,tone,gain} = this.source(type,freq,1.2,this.bus,t)
    gain.setValueAtTime(0,t)
    gain.linearRampToValueAtTime(vol,t+attack)
    if (hold) gain.setValueAtTime(vol,t+attack+hold)
    gain.exponentialRampToValueAtTime(vol*.001,t+time)
    tone.setValueAtTime(freq,t)
    tone.exponentialRampToValueAtTime(end,t+time)
    this.shots.add(source)
    source.onended = () => this.shots.delete(source)
    source.stop(t+time+.01)
  }

  bell() {
    if (!this.ctx || this.quiet || this.ctx.currentTime < this.bellReady) return
    this.bellReady = this.ctx.currentTime+.23
    for (const [delay, level] of [[0,1],[.174,.72]]) {
      this.play('noise',1870,.11*level,.052,delay,740,.002)
      this.play('sine',862,.125*level,1.74,delay,861,.003)
      this.play('sine',868,.041*level,1.22,delay,866,.004)
      this.play('sine',1703,.065*level,1.1,delay,1703,.003)
      this.play('sine',2335,.038*level,.72,delay,2335,.002)
    }
  }

  ding() {
    this.play('sine',880,.085,.72,0,880,.006,.12)
    this.play('sine',1760,.035,.48,.018,1760,.004,.08)
  }

  // The second axle follows at a distance, so the pair tightens at speed.
  clunk(points) {
    const speed = this.sim?.v || 0
    const gap = clamp(1.86/Math.max(1,speed),.04,.45)
    const force = points ? 1+.43*smooth(speed/39) : .16+.22*smooth(speed/28)
    for (const [delay,level] of [[0,force],[gap,force*.74]]) {
      this.play('noise',192,.68*level,.2,delay,82,.004)
      this.play('sine',109,.104*level,.18,delay,54,.005)
      if (points) {
        this.play('noise',1260,.24*level,.11,delay,343,.002)
        this.play('sine',438,.038*level,.23,delay+.026,390,.003)
      }
    }
  }

  event(ev) {
    if (!this.ctx || this.quiet) return
    const type = typeof ev === 'string' ? ev : ev.type
    if (type==='open' || type==='close') {
      const closing = type==='close'
      if (closing) for (let i=0; i<3; i++) this.play('sine',978,.071,.157,i*.245,978,.006,.088)
      this.play('noise',2120,.19,.88,.01,768,.062,.087)
      this.play('triangle',closing?196:121,.032,.98,.08,closing?104:199,.19,.33)
      this.play('noise',354,.14,1,.085,180,.21,.4)
      this.play('noise',137,.46,.24,doorDuration-.118,84,.005)
      this.play('sine',76,.084,.21,doorDuration-.096,43,.006)
    } else if (type==='switch') {
      this.clunk(true)
    } else if (type==='announce') {
      this.ding()
      this.announce(ev.detail,ev.exit,ev.terminal,ev.next)
    } else if (type==='emergency') {
      this.play('noise',1380,.41,1.8,0,650,.018,.23)
      for (let j=0; j<3; j++) this.play('sine',473,.108,.24,j*.29,473,.008,.091)
    } else if (type==='route' || type==='finish' || type==='cancelAnnouncement') this.stopSpeech()
  }

  announce(name,exit,terminal=false,next=true) {
    this.stopSpeech()
    const synth = window.speechSynthesis
    if (!this.announcements || !name) return
    const generation=this.announcementId
    const fallback=async()=>{
      if(!this.ctx?.decodeAudioData||generation!==this.announcementId)return
      const parts=[next&&!terminal&&'Nächster Halt',name,terminal?'Endstation. Fahrgäste bitte aussteigen.':exit].filter(Boolean)
      try{
        const clips=await localClips()
        if(!clips[name]||generation!==this.announcementId)return
        const buffers=await Promise.all(parts.filter(part=>clips[part]).map(part=>
          this.ctx.decodeAudioData(decodeBase64(clips[part]).buffer)))
        if(generation!==this.announcementId||this.quiet||!this.announcements)return
        let at=this.ctx.currentTime
        for(const buffer of buffers){
          const source=this.ctx.createBufferSource()
          source.buffer=buffer
          source.connect(this.bus)
          this.spoken.add(source)
          source.onended=()=>this.spoken.delete(source)
          source.start(at)
          at+=buffer.duration
        }
      }catch{ /* A failed clip must never interrupt the driving loop. */ }
    }
    synth?.getVoices()
    this.timer = setTimeout(()=>{
      if (this.quiet || !this.announcements) return
      const local = synth?.getVoices().filter(v=>v.localService===true && /^de([-_]|$)/i.test(v.lang))||[]
      const voice = local.find(v=>/^de[-_]DE$/i.test(v.lang)) || local[0]
      if (!voice||!window.SpeechSynthesisUtterance) return fallback()
      const stop = name.replace(/ \((.+)\)$/,', $1')
      let text
      if(terminal)text=stop+'. Endstation. Fahrgäste bitte aussteigen.'
      else text=(next?'Nächster Halt, ':'')+stop+'.'+(exit?' '+exit+'.':'')
      const speech = new window.SpeechSynthesisUtterance(text)
      speech.lang = voice.lang.replace('_','-')
      speech.voice = voice
      speech.volume = .65
      speech.rate = .96
      this.speech = speech
      speech.onstart=()=>{if(this.speech===speech)clearTimeout(this.timer)}
      speech.onend=()=>{if(this.speech===speech){clearTimeout(this.timer);this.speech=null}}
      speech.onerror=()=>{
        if(this.speech!==speech)return
        speech.onend()
        fallback()
      }
      this.timer=setTimeout(()=>{
        if(this.speech!==speech)return
        this.speech=null
        synth.cancel()
        fallback()
      },1800)
      try{
        if(synth.paused)synth.resume()
        synth.speak(speech)
      }catch{speech.onerror()}
    },880)
  }

  stopSpeech() {
    clearTimeout(this.timer)
    this.announcementId++
    for(const source of this.spoken)source.stop()
    this.spoken.clear()
    if (this.speech) {
      this.speech = null
      window.speechSynthesis.cancel()
    }
  }

  mute(val) { this.enabled = !val; this.sync() }
  pause(val) { this.paused = val; this.sync() }

  sync() {
    const silent = this.quiet
    if (silent) this.stopSpeech()
    if (!this.ctx) return
    clearTimeout(this.suspendTimer)
    const t = this.ctx.currentTime, gain = this.master.gain
    const current = gain.value
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(current,t)
    gain.linearRampToValueAtTime(silent ? 0 : .62,t+(silent ? .018 : .055))
    if (silent) {
      for (const source of this.shots) source.stop(t+.02)
      this.shots.clear()
      this.joint = undefined
      this.bellReady = 0
      // Let the reverb drain before freezing the graph. A quick pause or mute
      // then needs no restart, and a long one uses no audio processing time.
      this.suspendTimer = setTimeout(()=>{
        if (this.quiet && this.ctx.state==='running') {
          this.ctx.suspend().then(()=>this.wake()).catch(()=>{})
        }
      },1500)
    } else {
      this.wake()
      if (this.sim) this.update(this.sim)
    }
  }

  environment(sim,t) {
    const {s,track} = sim
    const street = smooth(((track.level?.(s)??track.height(s))-3.4)/3.6)*(1-lineTunnel(track,s))
    const stops = sim.service.stops, index = track.leg(s)
    const near = s-stops[index].pos < stops[index+1].pos-s ? stops[index] : stops[index+1]
    const local = s-near.pos
    const platform = smooth((local+76)/18)*(1-smooth((local-32)/16))
    const tunnel = (1-street)*(1-platform)
    const open = sim.doors
    this.early.gain.setTargetAtTime(.27*tunnel+.075*platform*(1-street),t,.13)
    this.tail.gain.setTargetAtTime((1-street)*(.31+.24*platform)+.026*street,t,.18)
    mix(this.vent,157,.076,t)
    mix(this.platform,560,.087*platform*(.37+.63*open),t,.16)
    mix(this.street,255,.124*street*(.65+.35*open)*(sim.night ? .65 : 1),t,.2)
    mix(this.drops,2350,sim.rain ? .21*street*(.8+.2*open) : 0,t,.17)
  }

  passing(distance,v,t) {
    // The opposite track is on the left. Its nose crosses zero first, followed
    // by the four bogies and the tail of the 34 m articulated unit.
    const audible = Number.isFinite(distance) && Math.abs(distance)<212
    if (!audible && !this.passingRoll.volume) return
    // At a standstill the renderer can stop calling update. Let the other
    // tram recede instead of holding a loud pass-by until the next input.
    const gain = this.passGain.gain
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(1,t,.05)
    if (v===0) gain.setTargetAtTime(0,t+.65,.66)
    const d = audible ? distance : Infinity
    const range = Math.max(0,d,-d-34)
    const body = 1/(1+(range/14)**2)
    const nose = 1/(1+(d/5)**2)
    let wheels = 0
    for (const axle of [3,11,23,31]) wheels += 1/(1+((d+axle)/3.2)**2)
    const radial = body ? d/Math.hypot(d,5) : 0
    const doppler = (343+v*radial)/(343-10.4*radial)
    const rush = .84+v*.014
    this.opposite.pan.setTargetAtTime(-.14-.62*body,t,.06)
    mix(this.passingRoll,184*doppler,(.37*body+.19*wheels)*rush,t,.045)
    mix(this.passingAir,1070*doppler,(.118*body+.14*nose+.052*wheels)*rush,t,.04)
    mix(this.passingMotor,277*doppler,.019*(body*.55+nose),t,.042)
  }

  update(sim) {
    if (this.sim !== sim) this.joint = undefined
    this.sim = sim
    if (!this.ctx || this.quiet) return
    const t = this.ctx.currentTime, {s,track,travel} = sim
    const sprint=sim.service?.sprint
    const v = clamp(sim.v,0,(sprint?320:160)/3.6)
    this.environment(sim,t)
    this.passing(sim.next ? sim.counterDistance : null,v,t)
    // The bell of a closing level crossing, fading with the distance.
    if (sim.crossingBell > 0 && !(this.crossingStrike > t)) {
      this.crossingStrike = t+.46
      this.play('sine',1244,.05*sim.crossingBell,.4,0,1240,.002)
      this.play('sine',3010,.018*sim.crossingBell,.21,0,3010,.002)
    }

    // Remove gravity and drag from the measured acceleration. A tram running
    // downhill with the power off should coast without a traction whine.
    const effort = sim.acc + .035 + (sprint?.000077:.00018)*v*v + 9.81*track.grade(s)
    const moving = smooth(v/.85)
    const power = clamp((effort-.045)/1.23,0,1)*moving
    const braking = clamp((-effort-.04)/1.27,0,1)*moving
    const regen = braking*smooth(v/4)
    const rolling = moving*Math.sqrt(v/(v+9))*1.22
    const texture = 1+.08*Math.sin(travel*.253)+.046*Math.sin(travel*1.067)
    mix(this.roll,78+v*2.83,.47*rolling*texture,t)
    mix(this.rail,222+v*13.4,(.19+.00145*v)*rolling*texture,t)
    mix(this.air,910+v*28,Math.min(.25,.00265*v+.000019*v*v),t,.12)
    mix(this.brake,1360+v*14,braking*(.031+.072*(1-smooth(v/9))),t)

    // Motor orders follow wheel speed. The inverter changes switching band
    // under load and its sideband shifts on regenerative braking.
    const shaft = sprint?44+5.23*v:34+6.32*v
    const carrier = 435+17*v+133*smooth((v-4)/.9)+187*smooth((v-12)/1.3)
    const load = (power+.67*regen)/(1+v/27)
    mix(this.drive,shaft,.009*rolling+.035*load,t)
    mix(this.motor,shaft*2.01,.028*load,t)
    mix(this.whine,carrier,.012*load,t)
    mix(this.sideband,carrier+shaft*(1.9-2.8*regen),.007*load,t)

    const bend = Math.abs(Math.sin(track.frame(s+3).a-track.frame(s-3).a))/6
    const rub = smooth((bend-.002)/.018)*rolling*(.73+.27*Math.sin(travel*.84))
    const pitch = 1037+v*7+21*Math.sin(travel*.57)
    mix(this.flange,pitch,.24*rub,t,.048)
    mix(this.squeal,pitch*1.012,.011*rub,t,.055)

    const joint = Math.floor((travel+1.6*Math.sin(travel*.091))/21)
    if (this.joint !== undefined && joint>this.joint && v>2) this.clunk(false)
    this.joint = joint
  }
}

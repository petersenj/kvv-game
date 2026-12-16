import {unzlibSync} from 'fflate'
import packed from './speeds-data.json' with {type:'json'}
import {RailSegments,railSegments} from './rail-segments.js'

// Each pair is oriented to the survey span, independent of which way a
// service is listed in the timetable. Zero means no numeric limit.
let limits,extra,tunnel
function unpack(raw){
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(raw):Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
  const data=unzlibSync(bytes)
  return new DataView(data.buffer,data.byteOffset,data.byteLength)
}
function prepare(){
  const data=unpack(packed.speeds),other=unpack(packed.extra)
  if(railSegments().count!==packed.count||data.byteLength!==packed.count*4||other.byteLength%28)
    throw Error('Gleisdaten und Streckenlimits passen nicht zusammen')
  limits=new Uint16Array(2*(packed.count+other.byteLength/28))
  for(let i=0;i<2*packed.count;i++)limits[i]=data.getUint16(2*i,true)
  extra=new RailSegments()
  tunnel=new RailSegments()
  for(let i=0;i<other.byteLength;i+=28){
    const cells=other.getInt32(i+24,true)?tunnel:extra
    const index=packed.count+i/28
    limits[2*index]=other.getInt32(i+16,true)
    limits[2*index+1]=other.getInt32(i+20,true)
    cells.add(other.getInt32(i,true)/100,other.getInt32(i+4,true)/100,
      other.getInt32(i+8,true)/100,other.getInt32(i+12,true)/100,{index})
  }
}

// A smoothed route can touch the *other* branch of a turnout for a few
// metres. Match a continuous path across the block, not a series of
// independent nearest points. Allow real survey gaps at a higher cost.
function connected(a,b){
  if(a.id===b.id)return true
  const p=a.seg,q=b.seg
  if(p.edge&&p.edge===q.edge)return (a.id&1)===(b.id&1)
  const u=a.id&1?0:p.len,v=b.id&1?q.len:0
  return Math.abs(p.x+u*p.dx-q.x-v*q.dx)<.03&&Math.abs(p.z+u*p.dz-q.z-v*q.dz)<.03
}

function candidates(track,s,previous){
  const k=Math.max(0,Math.min(track.yaw.length-1,s+600))
  const dx=Math.sin(track.yaw[k]),dz=-Math.cos(track.yaw[k]),offset=track.spacing[k]*.5
  const x=track.east[k]-dz*offset,z=track.north[k]+dx*offset
  const underground=track.tube&&track.level(s)<4.65
  const matches=[]
  const radius=underground?3:2
  for(let j=0;j<(underground?1:2);j++){
    const list=(underground?tunnel:j?extra:railSegments()).near(x,z)
    if(!list)continue
    for(const seg of list){
      const dot=dx*seg.dx+dz*seg.dz
      if(Math.abs(dot)<.9)continue
      const u=x-seg.x,v=z-seg.z
      const t=Math.max(0,Math.min(seg.len,u*seg.dx+v*seg.dz))
      const d2=(u-t*seg.dx)**2+(v-t*seg.dz)**2
      if(d2>radius*radius)continue
      // Near a fork both tracks can be within a few centimetres of
      // the nose. Compare their lateral separation along the car.
      const current={seg,id:seg.index*2+Number(dot<0),cost:0,parent:null}
      let best=previous.length?Infinity:0
      for(const path of previous){
        const cost=path.cost+(connected(path,current)?0:12)
        if(cost<best){best=cost;current.parent=path}
      }
      current.cost=best+d2+49*(dx*seg.dz-dz*seg.dx)**2
      matches.push(current)
    }
  }
  return matches
}

function sampleBlock(track,start,raw){
  // Keep untagged tracks in the search. An untagged siding must never
  // inherit the limit of a nearby fast main line.
  let previous=[]
  for(let i=0;i<=raw.length;i++){
    const matches=i===raw.length?[]:candidates(track,start+i,previous)
    if(!matches.length&&previous.length){
      let best=previous.reduce((a,b)=>a.cost<b.cost?a:b)
      for(let j=i-1;best;j--,best=best.parent)raw[j]=limits[best.id]
    }
    previous=matches
  }
}

// In Gleisfahrt the exact sequence of edges is known, including at a
// crossing or a switch. Use that sequence directly in either direction.
function railRuns(rail){
  const {starts}=railSegments(),runs=[]
  let pos=0
  for(const {edge,reverse,start,end} of rail.runs){
    for(let i=1;i<edge.chain.length;i++){
      const j=reverse?edge.chain.length-1-i:i-1
      const from=reverse?edge.length-edge.chain[j+1]:edge.chain[j]
      const limit=limits[(starts[edge.id]+j)*2+Number(reverse)]
      if(runs.at(-1)?.limit!==limit)runs.push({start:pos+from-start,limit})
    }
    pos+=end-start
  }
  return runs
}

function estimate(service,s){
  const c=service.curves.find(c=>Math.abs(c.angle)>.58 && s>=c.start-18 && s<c.start+c.length+21)
  if(c)return c.underground?25:35
  return service.ramps.some(r=>s>r.start && s<r.end)?50:60
}

const blockLength=512,gap=24
export class SpeedProfile {
  constructor(track){
    this.track=track
    this.blocks=new Map()
    this.end=track.route.stops[track.high].pos
  }
  build(start){
    // Sample the metre grid once. Overlap neighbouring blocks so a
    // small survey gap gets the same estimate from both directions.
    const raw=new Uint16Array(blockLength+2*gap),runs=[]
    if(!limits)prepare()
    if(this.track.route.rail){
      this.runs??=railRuns(this.track.route.rail)
      for(let i=0,j=0;i<raw.length;i++){
        while(this.runs[j+1]?.start<=start+i-gap)j++
        raw[i]=this.runs[j].limit
      }
    }else sampleBlock(this.track,start-gap,raw)
    for(let i=gap;i<gap+blockLength;i++){
      const s=start+i-gap
      let limit=raw[i]
      let estimated=raw[i]===0
      const route=this.track.route
      if(route.key==='S7 Baden-Baden'){
        const leg=route.stops.findIndex(stop=>stop.pos<=s&&route.stops[stop.index+1]?.pos>s)
        const from=route.stops[leg]?.id
        const to=route.stops[leg+1]?.id
        if(from==='08216:1844'&&to==='08211:35110'||from==='08211:35110'&&to==='08211:1847'){
          limit=160
          estimated=false
        }
      }
      if(estimated){
        let l=i,r=i
        while(i-l<gap&&!raw[l])l--
        while(r-i<gap&&!raw[r])r++
        limit=raw[l]&&raw[r]&&r-l<=gap+1?Math.min(raw[l],raw[r]):estimate(this.track.route,s)
      }
      const last=runs.at(-1)
      if(last&&last.limit===limit&&last.estimated===estimated)last.end=s+1
      else runs.push({start:s,end:s+1,limit,estimated})
    }
    this.blocks.set(start,runs)
    return runs
  }
  at(s){
    const start=Math.floor(s/blockLength)*blockLength
    const runs=this.blocks.get(start)||this.build(start)
    return runs.find(run=>s<run.end)
  }
  nextChange(s,range){
    const here=this.at(s),until=Math.min(this.end,s+range)
    for(let run=here;run.end<until;){
      run=this.at(run.end)
      if(run.limit!==here.limit)return run
    }
    return null
  }
  // Budget enough time to run from rest to rest under the same limits as
  // the driver. This is only evaluated for scoring when a stop is reached.
  runningTime(from,to,cap){
    if(to<=from)return 0
    const steps=Math.max(2,Math.ceil((to-from)/5)),ds=(to-from)/steps
    let v=0,time=0
    for(let i=1;i<=steps;i++){
      const s=from+i*ds
      const next=Math.min(Math.sqrt(v*v+1.75*ds),this.target(s,cap,to),
        Math.sqrt(1.86*Math.max(0,to-s)))
      time+=2*ds/(v+next)
      v=next
    }
    return time
  }
  target(s,maxSpeed,stop){
    // Check every reduction within braking distance. A short intermediate
    // limit can otherwise hide a much lower one just beyond it.
    let run=this.at(s)
    let square=(Math.min(maxSpeed,run.limit)/3.6)**2
    const until=Math.min(stop,this.end,s+square/1.7+10)
    while(run.end<until){
      run=this.at(run.end)
      const speed=run.limit/3.6
      const distance=Math.max(0,run.start-s-4-speed*2)
      square=Math.min(square,speed**2+1.7*distance)
    }
    return Math.sqrt(square)
  }
}

import * as T from 'three'
import { Batch,S,place,canvas,decal,glow,tint } from '../rendering/geometry.js'
import { hallStart, hallEnd } from '../stations/station.js'
import { toPlan } from '../stations/hbf/plaza-survey.js'
import { projection } from './pyramid.js'
import { SETT,STREET } from '../network/street-rails.js'
import { streetAsphalt } from '../world/roads/road-colors.js'
import { sett } from '../rendering/cobbles.js'
import { pyramidApproach } from './pyramid-track.js'
import { crossingAt } from './rail-crossings.js'
import { junctionDistance } from './junction-level.js'
import { junctionTilt } from './gradients.js'
import { marketSpans } from '../stations/tunnel/market-layout.js'
import { catenaryCovered } from './infrastructure/catenary-data.js'
import { lineTunnelDepth } from '../world/tunnels/line-tunnels-path.js'
import { getRailGraph } from '../network/sidetracks-graph.js'
import { riverBridgeAt } from '../world/bridges/river-bridges-data.js'
import { besideRamp,rampWall } from './ramp-tracks.js'
import { boxTunnel,boxTransition,retainingWalls,cityPortal } from '../world/tunnels/city-tunnel.js'

function railway(b,from,to,fork,single,outdoor,flags) {
  const len=to-from, z=-(from+to)/2
  // Keep the beds flush with the mapped adjacent tracks. Only ballasted
  // track has visible sleepers. Street rail has a dark flangeway instead.
  const paved=outdoor&&!!(flags&(8192|16)),grass=outdoor&&!paved&&!!(flags&4096)
  const center=single?0:-1.875
  if(paved||grass){
    const level=paved?.041:.007
    const color=paved?(flags&SETT?sett:flags&STREET?streetAsphalt:flags&16?0x858280:0x9a9993):0x86955b
    const surface=paved?(flags&SETT?S.sett:S.asphalt):S.lawn
    b.box(center,level-.115,z,single?2.78:6.53,.23,len,color,surface)
    for(const dir of [-1,1]){
      const side=dir<0&&!single?-3.75:0
      const a=side+dir*1.39,d=side+dir*(paved?2.04:1.75)
      if(flags&STREET){
        // The road lies a centimetre lower. Run out into it without a kerb.
        const e=d+dir*.1
        b.quad([a,level,-from],[d,level-.013,-from],[d,level-.013,-to],[a,level,-to],color,surface)
        b.quad([d,level-.013,-from],[e,-.173,-from],[e,-.173,-to],[d,level-.013,-to],color,surface)
      }else b.quad([a,level,-from],[d,-.173,-from],[d,-.173,-to],[a,level,-to],color,surface)
    }
  }else b.box(center,-.252,z,single?3.5:7.56,.24,len,0x535350,S.ballast)
  for(const x of single?[0]:[0,-3.75]){
    // The same slab joints as on the mapped track beside a regional line.
    if(paved&&single&&!(flags&16))for(let i=Math.ceil(from/1.25)*1.25;i<to;i+=1.25)
      b.box(x,.0415,-i,2.77,.004,.028,0x5a5751,S.rubber)
    if(!paved&&!grass)for (let i=from;i<to;i+=.6666667) {
      b.box(x,-.097,-i,2.526,.118,.24,0x62615f,S.concrete)
      for(const d of [-1,1]) {
        b.box(x+d*.753,-.039,-i,.328,.04,.176,0x303435,S.rubber)
        b.box(x+d*.634,-.008,-i,.061,.052,.098,0x887563,S.steel)
      }
    }
    for(const dir of [-1,1]){
      const r=x+.755*dir
      if(paved||grass){
        b.box(r,.029,z,.208,.035,len,0x302e2b,S.rubber)
        if(paved)b.box(r-.106*dir,.049,z,.032,.018,len,0x716c63,S.steel)
      }else{
        b.box(r,-.026,z,.137,.036,len,0x624b41,S.steel)
        b.box(r,.006,z,.052,.076,len,0x594740,S.steel)
      }
      b.box(r,.051,z,.078,.031,len,0xa7aeb1,S.steel)
      b.box(r,.068,z,.042,.005,len,0xc0c6c6,S.steel)
    }
    b.box(x,4.76,z,.025,.025,len,0x7d604b,S.steel)
    b.box(x,5.092,z,.016,.016,len,0x4c4946,S.steel)
  }
  if(fork||single||outdoor) return
  b.box(-1.875,-.028,z,.194,.22,len,0x4c5258,S.concrete)
  b.box(-1.875,.594,z,.072,.062,len,0x646e6d,S.steel)
  for(let i=from;i<to;i+=3)b.box(-1.875,.342,-i,.061,.621,.074,0x4a5354,S.steel)
}

function arch(a,z,inner=0) {
  return [-1.875+(5.033-inner)*Math.cos(a),1.85+(4.42-inner)*Math.sin(a),z]
}
function tunnel(b,from,to) {
  const len=to-from, z=-(from+to)/2
  const ring=(d,r=0)=>Array.from({length:25},(_,j)=>arch(Math.PI*j/24,-d,r))
  b.loft([ring(from),ring(to)],0x3e4a55,S.tunnel,false)
  for(let i=from;i<to;i+=3) {
    b.loft([ring(i,.021),ring(i+.051,.021)],0x252e36,S.tunnel,false)
    if(i%6===0){
      b.box(-1.875,5.2,-i,6.347,.045,.045,0x495056,S.steel)
      for(const x of [0,-3.75]){
        b.box(x,5.491,-i,.025,1.261,.025,0x373c44)
        b.box(x,4.831,-i,.41,.031,.041,0x484b4f)
      }
    }
  }
  for(const d of [-1,1]) {
    const at=x=>-1.875+x*d
    b.box(at(5.076),.835,z,.091,2.143,len,0x46525b,S.tunnel)
    b.box(at(4.385),.051,z,1.276,.456,len,0x515d67,S.concrete)
    b.box(at(3.783),.227,z,.063,.071,len,0xcfcfbb)
    b.box(at(4.874),1.257,z,.048,.048,len,0xae8130,S.steel)
    for (let j=0;j<6;j++) {
      b.box(at(4.827),1.627+.129*j,z,.079,.084,len,j===3?0x934626:0x22262b,S.rubber)
    }
    for(let i=from;i<to;i+=3) {
      b.box(at(4.775),1.936,-i,.085,.893,.08,0x4d565c,S.steel)
      b.box(at(4.875),.82,-i,.05,1.013,.051,0x65665d,S.steel)
      if(i%12===0) {
        b.box(at(4.56),2.906,-i,.184,.236,2.193,0x384556,S.steel)
        b.box(at(4.442),2.865,-i,.066,.147,1.996,0xdafbff,S.light)
        b.box(at(4.384),.521,-i,.6,.512,.793,0x394751,S.steel)
        b.box(at(4.043),.567,-i,.084,.173,.416,0x33d194,S.light)
      }
      if(i%48===0){
        b.box(at(4.316),1.31,-i-1,.612,1.977,.59,0x9d3e2d)
        b.box(at(3.991),1.532,-i-1,.066,.556,.41,0xe4ebe2,S.light)
        b.box(at(3.946),1.521,-i-1,.03,.398,.16,0xbe2e24)
      }
    }
  }
}
function outside(b,from,to,stop,single,f) {
  if(single){
    if(!stop && from%32===0){
      // Check both sides. A tangent can run alongside another track on
      // either side or have a turnout on both shoulders at the same time.
      const clear=d=>!getRailGraph().nearby(f.x+d*2.405*f.c,f.z+d*2.405*f.b,2.1).length
      const d=clear(-1)?-1:clear(1)?1:0
      if(!d)return
      b.box(d*2.405,2.77,-from,.137,6.037,.136,0x404f5e,S.steel)
      b.box(d*1.05,5.342,-from,2.76,.062,.047,0x404f5e,S.steel)
      b.bar([d*2.405,4.24,-from],[d*.751,5.34,-from],.035,0x404f5e,S.steel,5)
      b.box(0,5.059,-from,.035,.583,.031,0x393e43,S.steel)
    }
    return
  }
  for(const d of [-1,1]) {
    const x=-1.875+d*3.59
    if(!stop && from%24===0){
      b.box(x,2.852,-from,.14,5.84,.147,0x404f5e,S.steel)
      if(d<0)b.box(-1.875,5.32,-from,7.19,.032,.032,0x233541,S.steel)
    }
  }
}

export function buildSection(track,start,mat) {
  const root=new T.Group(),b=new Batch(),route=track.route
  const py=route.stops.find(q=>q.id==='py'&&Math.abs(q.pos-start)<280)
  const north=py&&route.ids[py.index-1]==='et'
  const crossing=marketSpans(track).filter(v=>v.start<=start+48&&v.end>=start)
  const ramp=route.ramps.find(r=>start+48>r.start-4&&start<r.end+4)
  const step=py||crossing.length||ramp&&Math.abs(ramp.mouth-start-24)<31?1:
    ramp||route.curves.some(c=>start+48>=c.start && start<=c.start+c.length) ? 2:4
  const boxEnd=ramp&&ramp.mouth+(ramp.down?56:-56)
  const base=track.frame(start)
  const near=route.stops.filter(a=>Math.abs(a.pos-start)<120)
  const specialSpans=route.stops.filter(a=>Math.abs(a.pos-start)<166&&
    (a.id==='k58'||a.id==='k501'||a.id==='08121:1114'&&a.railRef==='3'))
  const junctions=route.branches.filter(a=>Math.abs(a.pos-start)<120)
  const plaza=route.stops.find(q=>q.id==='k89'&&Math.abs(q.pos-start)<245)
  const merging=[],parts=[]
  for(let s=start;s<start+48;s+=step){
    const from=s, to=s+step
    if(to<track.begin || from>track.finish)continue
    if(crossing.some(v=>from>=v.start&&to<=v.end))continue
    if(plaza){
      const f=track.frame((s+to)*.5)
      const [u]=toPlan([f.x,f.z])
      // The embedded rails on the square are modelled once for all four tracks.
      if(u>-116 && u<89)continue
    }
    const stop=near.find(q=>q.pos+hallStart<=s+step*.5 && q.pos+hallEnd>=s+step*.5)
    const altitude=track.level(s+step*.5)
    const oneWay=!!track.oneWayAt?.((s+to)*.5)
    const narrow=track.railOffset((s+to)*.5)<.055||!!crossingAt(track,(s+to)*.5)
    const single=oneWay||track.soloAt?.(from)||narrow
    const d=py?projection(py.pos,north?1:-1,(s+to)/2):0
    const approach=d>=53&&d<204
    // Road and path crossings can be narrower than a section, and the second
    // track can be handed over to the surroundings within one.
    for(let a=from;a<to;){
      const first=b.p.length,solo=track.soloAt?.(a)
      let c=a+1
      while(c<to&&track.bed[c+600]===track.bed[a+600]&&track.soloAt?.(c)===solo)c++
      railway(b,a,c,approach&&d>150||stop&&!stop.surface,oneWay||solo||narrow,altitude>11.38,track.bed[a+600])
      // A paired span can end on a single rail. Its end vertices still
      // need the lateral shift, even when the gap there has reached zero.
      // Keep poles and other single-track scenery out of this correction.
      if(!oneWay&&!solo&&!narrow&&(track.railOffset(from)<=.055||track.railOffset(to)<=.055))
        merging.push([first,b.p.length])
      parts.push([first,oneWay])
      a=c
    }
    if(approach){
      pyramidApproach(b,from,to,py,north)
      continue
    }
    if (stop && !stop.surface)continue
    if(altitude<4.64) {
      const leg=track.leg(s+step*.5),a=route.stops[leg],c=route.stops[leg+1]
      const south=(a.id==='ko'||c.id==='ko')
      if(south||ramp&&Math.abs(s+step*.5-ramp.mouth)<56){
        boxTunnel(b,from,to,ramp)
      }else tunnel(b,from,to)
      if(!south&&ramp&&boxEnd>=from&&boxEnd<to)boxTransition(b,Math.round(boxEnd/step)*step)
    }else if(altitude<11.38)retainingWalls(b,track,from,to,ramp)
    else {
      // The separate span at Yorckstraße covers the entire branching fan.
      // A regular mast on either arm would stand in the other track. In a
      // junction with rails in its asphalt it would stand on the road.
      const f=track.frame(from),{x,z}=f
      const junction=x>=-1592&&x<=-1536&&z>=-863&&z<=-844||junctionDistance(x,z)<4
      const loop=single&&((x>=5742&&x<=5779&&z>=365&&z<=380)||
        (x>=5867&&x<=5884&&z>=446&&z<=472))
      // Between the head of such a ramp and the points there is no room
      // for a mast beside the converging surface tracks.
      const converging=route.ramps.some(r=>besideRamp(r.site)&&
        to>r.start-besideRamp(r.site).tail&&from<r.end+besideRamp(r.site).tail)
      if(!converging&&!junction&&!loop&&!specialSpans.some(q=>Math.abs(q.pos-from)<=115)&&!catenaryCovered(x,z)&&
        lineTunnelDepth(track,from)<-8&&!riverBridgeAt(x,z,2))
        outside(b,from,to,stop,single,f)
    }
  }
  const frames=new Map()
  let part=0
  for(let j=0;j<b.p.length;j+=3) {
    let x=b.p[j]
    const s=-b.p[j+2]
    let f=frames.get(s)
    if(!f){f=track.frame(s); frames.set(s,f)}
    while(part+1<parts.length&&parts[part+1][0]<=j)part++
    // Nothing beside a one-way rail belongs to a second track.
    const oneWay=parts[part]?.[1]
    if(!oneWay&&x<-2.32&&(f.offset>.055||merging.some(([lo,hi])=>j>=lo&&j<hi)))x+=3.75-2*f.offset
    else if(!oneWay&&x===-1.875)x+=1.875-f.offset
    b.p[j]=f.x-base.x+x*f.c
    b.p[j+1]+=f.y-base.y+junctionTilt(f.x,f.z,f.x+x*f.c,f.z+x*f.b)
    b.p[j+2]=f.z-base.z+x*f.b
  }
  b.mesh(mat.main,root)
  root.position.set(base.x,base.y,base.z)
  for(const branch of junctions) {
    let at=branch.pos-9
    // At Ebertstraße this spot is the top of the stairs to the underpass.
    const spot=track.frame(at)
    if(spot.x>-217&&spot.x<-203&&spot.z>978&&spot.z<983)at-=9
    if(at<track.begin||at>track.finish)continue
    if(at<start||at>=start+48)continue
    const arrow=branch.options[branch.index].yaw
    const sign=place(new T.Group(),track,at,1.835)
    const post=new Batch()
    post.box(0,1.43,0,.082,3.21,.083,0x74808a,S.steel)
    post.box(0,2.832,0,.621,.784,.185,0x0c111b,S.rubber)
    post.mesh(mat.main,sign)
    const tex=canvas(240,304,(g,w,h)=>{
      g.fillStyle='#08131a';g.fillRect(0,0,w,h)
      g.translate(120,119)
      g.rotate(Math.abs(arrow)>.23?Math.sign(arrow)*.74:0)
      g.strokeStyle='#ffcb34';g.lineWidth=21;g.lineCap='round';g.lineJoin='round'
      g.shadowColor='#ffc53b';g.shadowBlur=15
      g.beginPath();g.moveTo(0,76);g.lineTo(0,-78);g.moveTo(-62,-14);g.lineTo(0,-78);g.lineTo(62,-14);g.stroke()
      g.resetTransform();g.fillStyle='white';g.font='600 40px Inter';g.textAlign='center';g.fillText('W '+(branch.index+1),120,276)
    })
    decal(sign,tex,[0,2.832,.101],.591,.744,0,0,false)
    root.attach(sign)
  }
  for(const r of route.ramps) {
    const edge=r.mouth
    if(edge<start||edge>=start+48)continue
    const entry=place(new T.Group(),track,edge)
    const portal=new Batch()
    cityPortal(portal,r,besideRamp(r.site)&&(side=>rampWall(track,edge,side,r.site)))
    portal.mesh(mat.main,entry)
    root.attach(entry)
  }
  return root
}

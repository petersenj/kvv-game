import {S} from '../../rendering/geometry.js'
import {rampHeight} from '../../track/tunnel-grade.js'
import {besideRamp,rampWall} from '../../track/ramp-tracks.js'

// The shallow section south of Ettlinger Tor is cut-and-cover. A round
// bore would rise through the pavement at the three city portals. The
// width follows the existing double-track model and the station sleeves.
const axis=-1.875
const concrete=0x8e9390,metal=0x626e74,line=0x3f454c
const top=r=>r?Math.min(5.4,11.19-rampHeight(r,r.mouth)):5.4
const halfWidth=4.16

export function boxTunnel(b,from,to,ramp){
  const z=-(from+to)/2,len=to-from
  const h=top(ramp),w=halfWidth
  b.box(axis,h+.1,z,2*w+.8,.2,len,0x676d73,S.tunnel)
  for(const s of [-1,1]){
    const x=d=>axis+d*s
    b.box(x(w+.135),h/2-.2,z,.27,h+.4,len,0x7d8184,S.tunnel)
    b.box(x(w-.381),.043,z,.767,.526,len,0x767a7b,S.concrete)
    b.box(x(w-.704),.31,z,.09,.014,len,0xd4d8d3,S.paint)
    b.box(x(w-.09),1.25,z,.051,.056,len,0xdbbc80,S.paint)
    b.box(x(w-.06),h-.059,z,.125,.129,len,line,S.steel)
    for(const dy of [1.71,1.87,2.13,2.31]){
      b.box(x(w-.077),dy,z,.105,.083,len,dy===2.13?0x86453a:0x303a41,S.rubber)
    }
    for(let i=from;i<to;i++){
      if(i%4===0){
        b.box(x(w-.118),2.011,-i,.067,.732,.055,metal,S.steel)
        b.box(x(w-.054),1.249,-i,.087,.07,.049,line,S.steel)
      }
      if(i%8===0){
        b.box(x(w-.017),h/2,-i,.04,h,.033,line,S.rubber)
        b.box(x(w-.11),3.12,-i,.212,.228,1.94,line,S.steel)
        b.box(x(w-.22),3.08,-i,.024,.094,1.72,0xedf6fb,S.light)
        b.box(x(w-.047),.746,-i,.094,.2,.401,metal,S.steel)
        b.box(x(w-.098),.747,-i,.018,.104,.283,0x69e2af,S.light)
        const wire=x(1.875)
        b.box(wire,(h+5.011)/2,-i,.087,h-5.01,.087,metal,S.steel)
        b.box(wire,4.987,-i,.4,.077,.061,0x51585a,S.steel)
        b.box(wire,4.869,-i,.041,.197,.041,metal,S.steel)
      }
    }
  }
}

// Frame between the round tubes and the first flat-roofed segment. Its
// fascia closes only the annulus. It never spans the running clearance.
export function boxTransition(b,s){
  const h=5.39
  b.box(axis,h+.495,-s,10.48,.99,.31,0x676b70,S.concrete)
  for(const dir of [-1,1]){
    b.box(axis+dir*(halfWidth+.505),2.697,-s,1.01,5.83,.31,0x5c6268,S.concrete)
    const corner=(x,z)=>{
      const r=1.84+4.4*Math.sqrt(1-(x/5.033)**2)
      return [[axis+x*dir,Math.min(5.49,r),z],[axis+x*dir,5.5,z]]
    }
    for(let i=0;i<7;i++){
      const x=2.76+i*.21
      const face=u=>[...corner(u,-s-.13),...corner(u,-s+.13).reverse()]
      b.loft([face(x),face(x+.21)],0x5c6268,S.concrete)
    }
  }
}

export function retainingWalls(b,track,from,to,ramp){
  const len=to-from,z=-(from+to)/2
  const height=d=>11.78-track.height(d)
  const h0=height(from),h1=height(to)
  for(const sign of [-1,1]){
    // The cutting narrows towards adjoining surface tracks.
    const wall=d=>axis+sign*(besideRamp(ramp?.site)?rampWall(track,d,sign,ramp.site).wall:5.15)
    const x0=wall(from),x1=wall(to),x=(x0+x1)/2,width=Math.abs(x-axis)
    const across=d=>x0+(x1-x0)*(d-from)/len
    const section=(d,h)=>[[across(d)-.221,-.49,-d],[across(d)+.221,-.49,-d],[across(d)+.221,h,-d],[across(d)-.221,h,-d]]
    b.loft([section(from,h0),section(to,h1)],concrete,S.concrete)
    const cap=(u,v,r,color)=>{
      const row=(s,h)=>[[across(s)-r,h+u,-s],[across(s)+r,h+u,-s],[across(s)+r,h+v,-s],[across(s)-r,h+v,-s]]
      b.loft([row(from,h0),row(to,h1)],color,S.steel)
    }
    cap(.002,.055,.238,0x6a7479)
    cap(.61,.645,.03,line)
    cap(1.017,1.07,.037,metal)
    b.box(x-sign*.247,.558,z,.065,.09,len,0x494e51,S.steel)
    // Keep the walkway outside the 3.2 m half-width of two passing trains.
    const walk=Math.max(3.3,width-.963),path=width-.205-walk
    if(path>.2){
      b.box(axis+sign*(walk+path/2),.02,z,path,.523,len,0x848582,S.concrete)
      b.box(axis+sign*(walk+.055),.287,z,.078,.016,len,0xe3e1ce,S.paint)
    }
    // Closely spaced thin bars at the lip of the open cutting.
    for(let j=from*4;j<to*4;j++){
      const d=j/4,y=h0+(h1-h0)*(d-from)/len
      const w=j%8===0?.054:.018
      b.box(across(d),y+.537,-d,w,1.03,w,metal,S.steel)
    }
    for(let d=from;d<to;d++){
      if(d%6===0){
        const y=height(d)
        b.box(x-sign*.224,y/2,-d,.014,y,.029,0x55585a,S.rubber)
      }
      if(d%24===0){
        // On a narrow section the mast stands on the wall itself.
        const mast=width<3.8?x:x-sign*.368
        b.box(mast,2.998,-d,.147,5.85,.147,0x626e78,S.steel)
        b.box(mast,.355,-d,.262,.44,.261,metal,S.steel)
        b.box(x-sign*2.114,5.533,-d,3.55,.079,.081,metal,S.steel)
        b.bar([mast,4.48,-d],[x-sign*2.957,5.525,-d],.032,metal,S.steel,5)
        b.box(axis+sign*1.875,5.14,-d,.039,.77,.038,line,S.steel)
        b.box(axis+sign*1.875,4.874,-d,.593,.03,.032,line,S.steel)
      }
    }
  }
}

// beside gives the distance of the adjoining surface rail and of the
// retaining wall on each side. The parapet has to end before the trams.
export function cityPortal(b,r,beside){
  const ceiling=top(r)-.032
  const wall=11.94-rampHeight(r,r.mouth)
  const side=r.down?1:-1
  const height=wall-ceiling
  const half=dir=>beside?Math.min(5.515,beside(dir).rail-1.52):5.515
  const left=half(-1),right=half(1),middle=axis+(right-left)/2,span=left+right
  b.box(middle,wall-height*.5,0,span,height,4.64,concrete,S.concrete)
  // Everything below the street keeps its full width under those tracks.
  if(span<11)b.box(axis,ceiling+.04,0,11.03,.08,4.64,concrete,S.concrete)
  b.box(middle,wall+.017,0,span+.22,.071,4.83,metal,S.steel)
  b.box(middle,ceiling+.049,side*2.345,Math.min(9.33,span-.2),.115,.104,line,S.steel)
  for(const dir of [-1,1]){
    const x=axis+dir*4.793
    b.box(x,ceiling*.5-.211,0,1.315,ceiling+.422,4.67,concrete,S.concrete)
    b.box(x,ceiling*.48,side*2.361,1.199,ceiling*.96,.058,0x787e7d,S.concrete)
    // Close the step between a narrow cutting and the wider tunnel.
    const inner=beside?beside(dir).wall-.2:5
    if(inner<4.1)b.box(axis+dir*(inner+4.18)/2,ceiling*.5-.211,side*2.2,4.18-inner,ceiling+.422,.3,concrete,S.concrete)
    b.box(x-dir*.559,1.95,side*2.395,.075,3.31,.062,metal,S.steel)
    b.box(x-dir*.356,1.34,side*2.399,.324,.528,.092,0x4d595f,S.steel)
    b.box(x-dir*.356,1.34,side*2.453,.213,.217,.024,0xf3cb52,S.paint)
    b.box(x-dir*1.081,3.16,side*.26,.169,.112,2.68,0xe8f5fb,S.light)
  }
  for(const h of [.448,.911])b.box(middle,wall+h,side*1.84,span-.26,.051,.061,metal,S.steel)
  for(let i=-21;i<=21;i++){
    if(Math.abs(i*.255)>(i<0?left:right)-.13)continue
    const width=i%7===0?.066:.018
    b.box(axis+i*.255,wall+.478,side*1.84,width,.915,width,metal,S.steel)
  }
}

import { clamp01 as clamp } from '../../shared/math.js'
import {plazaSurvey} from './plaza-survey.js'

// Local metres above the forecourt origin (world y = 11.50). The existing
// kerbs are about 15 cm above rail according to Karlsruhe GR 2025/0121 p.2.
// https://web1.karlsruhe.de/ris/oparl/bodies/0001/downloadfiles/00664741.pdf
export const plazaRail=.0695
export const plazaKerb=plazaRail+.15
const low=.062,endRun=2.9

// VBK, 15 Sep 2026: a 10 m precast section, 34 cm above rail, on 22 & 23.
// Their exact chainages and ramp lengths are estimates. Centre them over
// the first two NET 2012 doors at the stop position on 22 (u = -7.7) and
// at the mapped stopping board on 23 (u = -81).
// https://www.vbk.info/unternehmen/pressemitteilungen/meldungen/die-barrierefreiheit-am-karlsruher-bahnhofsvorplatz-wird-provisorisch-verbessert.html
export const plazaRaised={22:-16.5,23:-72.2}
export const plazaHalfPlate=5,plazaRamp=3.4

// Local (u, inward trim) pairs in metres. Only inset the surveyed polygon
// where the articulated cars sweep through the original kerb. These are
// the rounded envelope of NET 2012 and ET 2010 at *kerb* height, including
// the two passing vehicle models. In the western curve the inside of a car
// on 21 also sweeps the back of 22. Leave all four rail centrelines intact.
// The raised section on 23 lies in this curve and reaches up to the sills.
const trims={
  21:{front:[[-93.05,0],[-92.64,.36],[-91.45,.41],[-89.3,.36],[-84.54,.1],[-81.65,.13],
    [-78.74,.092],[-76.7,.145],[-72.7,.17],[-70.45,.14],[-68.28,.04],[-66.4,.1],
    [-61.85,.185],[-60.27,.16],[-55.7,.185],[-20.15,.12],[-10.5,.14],[-9.15,.053],[-9,0]]},
  22:{front:[[-85.35,0],[-83.9,.09],[-81.75,.15],[-76.5,.185],[-71.7,.11],[-69.85,.034],
    [-62.55,.075],[-48,0],[-37,0],[-36.5,.021],[-32,0]],
    back:[[-84.55,0],[-83.9,.12],[-82.23,.32],[-79,.35],[-76.5,.43],[-74.2,.32],
      [-71.9,.245],[-68.95,.12],[-65.24,.095],[-64.25,0]]},
  23:{front:[[-80.6,0],[-80,.045],[-77.6,.045],[-75.84,.145],[-72.7,.215],[-70.11,.315],[-65.85,.17],[-62.6,.083],
    [-60.8,.13],[-47.6,.125],[-46,.08],[-22.45,.056],[-8,.022],[-7,0]]},
  24:{front:[[-87.4,0],[-85.9,.192],[-85.63,.21],[-83.85,.104],[-81.6,0]]}
}

function interpolate(rows,u,index){
  if(!rows.length||u<rows[0][0]||u>rows.at(-1)[0])return 0
  let a=0,b=rows.length-1
  while(b-a>1){
    const m=(a+b)>>1
    if(rows[m][0]>u)b=m
    else a=m
  }
  const left=rows[a],right=rows[b]
  return left[index]+(right[index]-left[index])*(u-left[0])/(right[0]-left[0])
}
const profiles={}
function profile(ref){
  const ring=plazaSurvey.platforms[ref]
  const xs=ring.map(p=>p[0]),start=Math.min(...xs),end=Math.max(...xs)
  const {front,back=[]}=trims[ref],center=plazaRaised[ref]
  xs.push(start+endRun,end-endRun,...front.map(p=>p[0]),...back.map(p=>p[0]))
  if(center)for(const d of [-1,1])xs.push(center+d*plazaHalfPlate,center+d*(plazaHalfPlate+plazaRamp))
  const dir=ref<23?1:-1
  const rows=[]
  for(const u of [...new Set(xs)].sort((a,b)=>a-b)){
    const v=[]
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[a,b]=ring[(i+1)%ring.length]
      if(u<Math.min(x,a)||u>Math.max(x,a))continue
      if(x===a)v.push(z,b)
      else v.push(z+(b-z)*(u-x)/(a-x))
    }
    const near=(dir>0?Math.min(...v):Math.max(...v))+dir*interpolate(front,u,1)
    const far=(dir>0?Math.max(...v):Math.min(...v))-dir*interpolate(back,u,1)
    const base=low+(plazaKerb-low)*clamp(Math.min(u-start,end-u)/endRun)
    const rise=center?.19*clamp((plazaHalfPlate+plazaRamp-Math.abs(center-u))/plazaRamp):0
    rows.push([u,near,far,base+rise])
  }
  const ring2=rows.map(([u,v])=>[u,v])
  // The pointed end of an island is a single corner, shared by both sides.
  for(let i=rows.length-1;i>=0;i--){
    const [u,v,w]=rows[i]
    if(Math.abs(w-v)>.0001)ring2.push([u,w])
  }
  return {start,end,rows,ring:ring2}
}
for(const ref of Object.keys(plazaSurvey.platforms))profiles[ref]=profile(ref)

// Shared by the 3D meshes, people, walking surface and station map.
// Section columns: u, boarding face v, back face v, surface height.
export const plazaSections=ref=>profiles[ref].rows
export const plazaOutline=ref=>profiles[ref].ring
export const plazaLevel=(ref,u)=>interpolate(profiles[ref].rows,u,3)
export function plazaSurface(u,v){
  for(const ref of [21,22,23,24]){
    const {start,end,rows}=profiles[ref]
    if(u<start||u>end)continue
    const a=interpolate(rows,u,1),b=interpolate(rows,u,2)
    if(v>=Math.min(a,b)&&v<=Math.max(a,b))return interpolate(rows,u,3)
  }
  return null
}

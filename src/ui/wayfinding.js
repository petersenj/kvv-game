import {shortLengths,shortLength,shortDoors,longLengths,longLength,longDoors,longPitch,gt6Windows,gt8Windows} from '../vehicles/vehicle-layout.js'
import * as dualModel from '../vehicles/models/gt8-100c-2s.js'

// A fan of rails based on the radial plan of Karlsruhe. It is the same
// sign on the line selector, the cab menu and the loading screen.
export const fanSign=`<svg class="fanSign" viewBox="0 0 42 39" fill="none" stroke="currentColor" stroke-width="3.1" aria-hidden="true">
 <path d="M21 2v35M14 37v-8Q14 19 2 11M28 37v-8q0-10 12-18M8 37v-7q0-5-7-10M34 37v-7q0-5 7-10"/>
 <path d="M21 32Q21 15 10 5M21 32Q21 15 32 5"/><path stroke-width="2" d="M8 36h26"/>
</svg>`

function bogie(x){
  return `<g transform="translate(${x},0)" fill="#17212b"><rect x="-16" y="47" width="32" height="6" rx="1"/>
    <circle cx="-10" cy="52" r="5"/><circle cx="10" cy="52" r="5"/>
    <path d="M-11 52h2M9 52h2" stroke="#859098" stroke-width="3"/></g>`
}
const door=(x,sprint,width=17)=>`<g transform="translate(${x},0) scale(${width/17},1)">
  <rect x="-8.5" y="20.5" width="17" height="29" rx="1.5" fill="#121e28"/>
  <rect x="-7" y="22" width="6.4" height="23" rx="1.2" fill="#496071"/>
  <rect x=".6" y="22" width="6.4" height="23" rx="1.2" fill="#496071"/>
  <path d="M-7 39h14" stroke="${sprint?'#df2438':'#e4b424'}" stroke-width="1.4"/>
  <circle cx="-4.2" cy="36" r=".95" fill="#ffe852"/></g>`
const pantograph=x=>`<path d="M${x} 16l-22-9 13-5m-6 0h12m-5 4 15 9" stroke="#142331" stroke-linecap="round" fill="none" stroke-width="1.75"/>`

export function vehicleDrawing(model){
  const sprint=model==='Sprint 320',regional=model==='ET 2010',short=model==='GT6-70D/N',long=model==='GT8-70D/N',dual=model===dualModel.model
  const gt=short||long||dual
  const {lengths,length:total,doors:doorAt,pitch,windows}=dual?dualModel:short?
    {lengths:shortLengths,length:shortLength,doors:shortDoors,pitch:longPitch,windows:gt6Windows}:
    {lengths:longLengths,length:longLength,doors:longDoors,pitch:longPitch,windows:gt8Windows}
  const scale=468/total,project=z=>10+z*scale
  let at=0
  const starts=gt?lengths.map(length=>{const start=at;at+=length+pitch;return start}):[]
  const outline=sprint?'M82 44 Q84 37 96 33 Q116 26 132 18 Q137 15 150 15 H338 Q351 15 356 18 Q371 26 392 33 Q407 38 406 44 L394 50 H94Z':
    'M10 48 Q5 43 7 34 L12 20 Q14 16 22 16 H466 Q474 16 476 20 L481 34 Q483 43 478 48 L470 50 H18Z'
  const doors=sprint?[162,326]:gt?doorAt.map(project):regional?[57,185,304,432]:[54,133,244,355,434]
  const segments=sprint?[]:gt?starts.slice(1).map(z=>project(z-pitch/2)):regional?[148,342]:[158,330]
  const jointWidth=gt?pitch*scale:10
  const fill=sprint?'#fdfdfa':'#ffd031'
  const pane=(x,width=18)=>`<rect x="${x-width/2}" y="22.4" width="${width}" height="12.3" rx="1.25" fill="#334b5b"/><path d="M${x+width/6} 23l-7 11h5l7-11Z" fill="#ffffff15"/>`
  let panes=''
  if(gt)windows.forEach((section,i)=>section.forEach(([a,b])=>{
    panes+=pane(project(starts[i]+(a+b)/2),(b-a)*scale)
  }))
  else for(let x=sprint?179:45;x<(sprint?321:460);x+=sprint?22:21.8){
    if(segments.some(v=>Math.abs(v-x)<10)||doors.some(v=>Math.abs(v-x)<15))continue
    panes+=pane(x)
  }
  const bogies=dual?[project(3.82),...segments,project(total-3.82)]:gt?[project(4.08),...starts.flatMap((z,i)=>
    i>0&&i<lengths.length-1&&(!long||i!==2)?[project(z+lengths[i]/2)]:[]),project(total-4.08)]:
    sprint?[143,345]:[48,174,314,440]
  return `<svg class="vehicleDrawing" viewBox="0 -2 488 65" role="img" aria-label="${model}">
    <defs><clipPath id="bodyCut"><path d="${outline}"/></clipPath></defs>
    <path d="M-8 57.5H508" stroke="#22313b" stroke-width="1.2"/>
    <path d="M-12 60H500" stroke="#445562" stroke-width="2" stroke-dasharray="4 5"/>
    ${pantograph(sprint?231:short?244:267)}
    <path d="M${sprint?'152 15h73m13 0h82':'42 16h52m12 0h39m45 0h47m44 0h29m42 0h87'}" stroke="#425465" stroke-width="7"/>
    ${bogies.map(bogie).join('')}
    <path d="${outline}" fill="${fill}" stroke="#111b24" stroke-width="1.3"/>
    <g clip-path="url(#bodyCut)">
      <path d="M-10 47H506" stroke="${sprint?'#253541':'#ae1d2a'}" stroke-width="5.6"/>
      <path d="M-8 41H496" stroke="${sprint?'#e11d3b':'#c62835'}" stroke-width="1.9"/>
      <path d="M-10 28.5H501" stroke="#14212a" stroke-width="16"/>
      ${panes}
      ${sprint?'':'<path d="M28 19v20H1V19zm432 0v20h28V19z" fill="#1e303c"/><path d="M12 22h12v10H9zm464 0h-12v10h15z" fill="#547482"/>'}
      ${doors.map(x=>door(x,sprint,gt?1.5*scale:17)).join('')}
      ${segments.map(v=>`<rect x="${v-jointWidth/2}" y="16" width="${jointWidth}" height="34" fill="#35414b"/><path d="M${v-3} 17v32m3-32v32m3-32v32" stroke="#14232d" stroke-width="1.5"/>`).join('')}
      <path d="M0 37H500" stroke="#12212b" stroke-width=".75" opacity=".5"/>
      <path d="M0 16H500" stroke="#fff9" stroke-width="1.45"/>
    </g>
  </svg>`
}


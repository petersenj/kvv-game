import {$,icon,meters} from './ui.js'
import {linePlate} from './station-search.js'
import {previewSwitch} from '../network/switch-choices.js'

// A route strip in the same order as the instrument in the cab. The
// finger targets span the whole diagram, including the track lines.
export function switchPanel(api,show){
  const sim=api.sim,b=sim.switchInfo
  if(!b||!sim.free)return
  const stop=b.kind==='platform'||b.kind==='bay'
  const title=b.kind==='rail'?(sim.service.stops[b.stationIndex]?.name||sim.here.name):b.title
  const n=b.options.length
  const rows=b.options.map((_,i)=>previewSwitch(sim,b,i))
  const height=n*68
  const straight=b.options.findIndex(o=>o.side==='Geradeaus'||(!b.kind||b.kind==='bay')&&Math.abs(o.yaw)<.12)
  const middle=straight<0?height/2:34+68*straight
  // The straight part of the fan aligns with the track ahead. These
  // branches are schematic, including a clickable plate for each leg.
  const path=i=>{
    const y=34+i*68,dy=Math.abs(y-middle)
    const left=48+Math.max(0,29-dy*.27)
    return `M0 ${middle}H${left}L122 ${y}H181`
  }
  show(title,`<section id="turnoutTable" aria-label="Fahrwege">
    <div class="turnoutGrid">
      <svg viewBox="0 0 181 ${height}" preserveAspectRatio="none" aria-hidden="true">
        ${rows.map((_,i)=>`<path d="${path(i)}"/>`).join('')}
        <path class="chosenPath"/>
        <path class="nose" d="M5 ${middle-8}h23l11 8 -11 8H5z"/>
        <path class="noseWindow" d="M24 ${middle-5}v10l7-5z"/>
      </svg>
      <div id="turnoutOptions" role="group" aria-label="${stop?'Bahnsteiggleise':'Abzweige'}"></div>
    </div>
    <footer><span><kbd>Q</kbd><kbd>E</kbd> Vorschau</span><span><kbd>↵</kbd> Stellen</span>
      <span class="turnoutLegend">${icon('check')} Eingestellt</span></footer>
  </section>`)
  const menu=$('menu'),panel=$('turnoutTable'),group=$('turnoutOptions')
  menu.querySelector('.dialogHead small').textContent=stop?'Gleis wählen':
    b.kind==='extension'?'Fahrtziel wählen':'Weiche stellen'
  const distance=document.createElement('strong')
  distance.className='turnoutDistance'
  distance.textContent=meters(b.distance)
  distance.setAttribute('aria-label','In '+distance.textContent)
  $('dismiss').before(distance)
  let current=b.index
  const buttons=rows.map(({name,code,description},i)=>{
    const button=document.createElement('button')
    button.type='button'
    button.dataset.branch=i
    button.title=name+' · '+(code?code+' ':'')+description
    button.setAttribute('aria-pressed',String(i===b.index))
    button.innerHTML=`<span class="turnoutLabel"><span class="turnoutText"><b></b><small></small></span>
        ${i===b.index?icon('check'):''}</span>`
    button.querySelector('b').textContent=name
    button.querySelector('small').textContent=description
    if(code)button.querySelector('small').prepend(linePlate(code))
    button.onfocus=()=>highlight(i)
    button.onpointerenter=e=>{if(e.pointerType==='mouse')highlight(i)}
    button.onclick=()=>apply(i)
    group.append(button)
    return button
  })
  function highlight(i,focus=false){
    current=i
    panel.querySelector('.chosenPath').setAttribute('d',path(i))
    buttons.forEach((button,j)=>button.classList.toggle('aimed',j===i))
    if(focus)buttons[i].focus()
  }
  function apply(i){
    if(i!==b.index)sim.switch(i-b.index)
    api.resume()
  }
  // Focus the committed route without treating the mouse already over
  // the dialog as a selection. Escape is handled by the native dialog.
  highlight(b.index,true)
  menu.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(e.key==='Enter'&&document.activeElement!==$('dismiss')){
      e.preventDefault()
      apply(current)
      return
    }
    const turn={KeyQ:-1,KeyE:1,ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.code]
    if(!turn)return
    e.preventDefault()
    highlight((n+current+turn)%n,true)
  }
}

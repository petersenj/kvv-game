import {options,graphicsPresets} from '../rendering/graphics.js'

const labels={
  resolution:'Auflösung',adaptive:'Dynamische Auflösung',samples:'Kantenglättung',textures:'Bodentexturen',filtering:'Anisotrope Filterung',
  distance:'Sichtweite',vegetation:'Vegetation',shadows:'Schatten',reflections:'Spiegelungen',lighting:'Beleuchtung',scenery:'Straßenleben'
}

export function graphicsMenu(mobile){
  const controls=Object.entries(labels).map(([key,title])=>
    `<label>${title}<select id="gfx-${key}" data-option="${key}">
      ${options[key].map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}
    </select></label>`).join('')
  return `<section class="graphics" id="picture" hidden>
    <div class="pixelBoard" aria-live="polite">
      <div><small id="profileName"></small><b id="pixels"></b></div>
      <span id="renderInfo"></span>
    </div>
    <div class="segments" id="graphics" aria-label="Grafikprofile">
      ${graphicsPresets(mobile).map(({name},i)=>`<button data-index="${i}">${name}</button>`).join('')}
    </div>
    <div class="pictureOptions">${controls}</div>
    <span id="graphicsLimit" hidden></span>
  </section>`
}

export function bindGraphics(world){
  const presets=graphicsPresets(world.limits.mobile)
  const panel=document.getElementById('picture')
  const buttons=panel.querySelectorAll('button')
  const fields=panel.querySelectorAll('select')
  function sync(){
    const {graphics,plan}=world
    const index=presets.findIndex(p=>Object.keys(options).every(k=>p[k]===graphics[k]))
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)))
    fields.forEach(f=>f.value=graphics[f.dataset.option])
    panel.querySelector('#profileName').textContent=index<0?'Individuell':presets[index].name
    panel.querySelector('#pixels').textContent=plan.width+' × '+plan.height
    const aa=plan.samples?plan.samples+'× MSAA':'MSAA aus'
    panel.querySelector('#renderInfo').textContent=plan.sceneWidth!==plan.width?
      'Intern '+plan.sceneWidth+' × '+plan.sceneHeight+' · '+aa:'WebGL 2 · '+aa
    if(plan.dynamic<1)panel.querySelector('#renderInfo').textContent+=' · dynamisch '+Math.round(plan.dynamic*100)+' %'
    const limits=Object.keys(labels).filter(k=>plan[k]!==graphics[k]).map(k=>{
      const choice=options[k].find(([value])=>value===plan[k])
      return labels[k]+' '+(choice?.[1]??plan[k])
    })
    const note=panel.querySelector('#graphicsLimit')
    note.hidden=!limits.length
    note.textContent='Für dieses Gerät angepasst · '+limits.join(' · ')
  }
  buttons.forEach(b=>b.onclick=()=>{world.setGraphics(presets[b.dataset.index]);sync()})
  fields.forEach(f=>f.onchange=()=>{
    world.setGraphics({...world.graphics,[f.dataset.option]:+f.value})
    sync()
  })
  sync()
  return sync
}

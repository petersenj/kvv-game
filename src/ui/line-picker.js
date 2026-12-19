import {$,icon,meters} from './ui.js'
import {lines,stopName,route} from '../network/network.js'
import {paintStyle} from '../network/line-colors.js'
import {linePlate as badge} from './station-search.js'

// Shared service codes group the main route, short workings and diversions.
// The line list is also searchable by any stop, including intermediate calls.
const norm=s=>s.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]/g,'')
const byCode=new Map()
const lineMetres=i=>{const trip=route(i);return trip.end-trip.stops[0].pos}
const variants=lines.map((l,i)=>{
  const [code,...tail]=l.id.split(' ')
  if(!byCode.has(code))byCode.set(code,[])
  const row={...l,i,code,name:tail.join(' '),
    length:meters(typeof __LINE_METRES__==='undefined'?lineMetres(i):__LINE_METRES__[i]),
    search:[l.id,...l.ends,...new Set([...l.stops,...l.back].map(stopName))].map(norm)}
  byCode.get(code).push(row)
  return row
})
const label=(s,tag='span')=>{
  const el=document.createElement(tag)
  el.textContent=s
  return el
}
const type=id=>/^S\d/.test(id)?1:/^\d+$/.test(id)?0:2
const categories=['Straßenbahn','Stadtbahn','Weitere Linien']
const codes=[...byCode.keys()].sort((a,b)=>a.localeCompare(b,'de',{numeric:true}))
export const lineCatalogue=`<aside id="catalogue" hidden aria-label="Linienauswahl">
 <div class="catalogueHead"><button id="backToPlan" aria-label="Zurück zum Netzplan">${icon('back')}</button>
 <input id="lineFilter" type="search" autocomplete="off" placeholder="Linie oder Haltestelle" aria-label="Linie oder Haltestelle suchen"></div>
 <div id="lineIndex"></div>
 <div id="lineResults" aria-live="polite"></div>
 <button id="customTrip">${icon('pin')} Eigene Strecke ${icon('arrow')}</button>
</aside>`

export function mountLines(onPick,preview){
  const button=$('lineSelect'),menu=$('menu'),panel=$('catalogue')
  const board=$('lineIndex'),field=$('lineFilter'),results=$('lineResults')
  let selected,choice
  const activate=i=>{close(false);onPick(i)}
  function showPreview(row){
    if(!row)return
    for(const entry of results.querySelectorAll('button')){
      entry.classList.toggle('onMap',Number(entry.dataset.route)===row.i)
    }
    preview(row)
  }
  function showRoutes(rows,title){
    results.replaceChildren(label(title,'small'))
    for(const row of rows){
      const option=document.createElement('button')
      option.dataset.route=row.i
      option.setAttribute('aria-pressed',String(selected===row.i))
      const title=label(row.ends[0],'b')
      const details=label('','span')
      const short=row.name?row.name+' · ':''
      details.append(title,label(short+'ab '+row.ends[1]+' · '+row.length,'span'))
      option.append(badge(row.code),details)
      option.insertAdjacentHTML('beforeend',icon(row.i===selected?'check':'right'))
      option.onclick=()=>activate(row.i)
      option.onpointerenter=event=>{if(event.pointerType==='mouse')showPreview(row)}
      option.onfocus=()=>showPreview(row)
      results.append(option)
    }
    showPreview(rows.find(r=>r.i===selected)||rows[0])
    results.scrollTop=0
  }
  function focusLine(code){
    choice=code
    field.value=''
    board.hidden=false
    const list=byCode.get(code)
    for(const b of board.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.line===code))
    showRoutes(list,list.length===1?'Strecke der Linie '+code:'Linie '+code+' · '+list.length+' Fahrwege')
  }
  for(const [index,name]of categories.entries()){
    const group=document.createElement('div')
    board.append(label(name,'small'),group)
    for(const code of codes.filter(id=>type(id)===index)){
      const b=label(code,'button')
      b.dataset.line=code
      b.style.cssText=paintStyle(code)
      b.setAttribute('aria-label','Linie '+code)
      b.onclick=()=>{
        const list=byCode.get(code)
        if(list.length===1)return activate(list[0].i)
        focusLine(code)
        if(panel.scrollHeight>panel.clientHeight)results.scrollIntoView({block:'nearest'})
      }
      group.append(b)
    }
  }
  function open(){
    panel.hidden=false
    for(const el of menu.children){
      if(el!==panel&&!el.classList.contains('dialogHead'))el.inert=true
    }
    button.setAttribute('aria-expanded','true')
    focusLine(variants[selected]?.code||choice||'1')
    panel.scrollTop=0
    const keyboard=matchMedia('(pointer: fine)').matches
    ;(keyboard?field:$('backToPlan')).focus({preventScroll:true})
  }
  function close(restore=true){
    if(panel.hidden)return
    panel.hidden=true
    for(const el of menu.children)el.inert=false
    button.setAttribute('aria-expanded','false')
    if(restore)preview()
    button.focus({preventScroll:true})
  }
  field.oninput=()=>{
    const query=norm(field.value)
    if(!query)return focusLine(choice)
    board.hidden=true
    const exact=byCode.get(field.value.trim().toUpperCase())
    const matches=exact||variants.filter(r=>r.search.some(k=>k.includes(query)))
    showRoutes(matches,!matches.length?'Keine passende Linie':matches.length===1?'Ein Fahrweg':matches.length+' Fahrwege')
  }
  panel.onkeydown=e=>{
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();close()
    }else if(e.key==='Enter'&&e.target===field){
      e.preventDefault();results.querySelector('button')?.click()
    }else if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      const items=Array.from(results.querySelectorAll('button'))
      const i=items.indexOf(e.target)
      if(i===0&&e.key==='ArrowUp')field.focus()
      else items[Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus()
    }
  }
  $('backToPlan').onclick=()=>close()
  $('customTrip').onclick=()=>activate(-1)
  button.onclick=open
  return {close,update(i,end){
    selected=i
    const row=variants[i]
    button.replaceChildren()
    const title=row?end||row.ends[0]:'Eigene Strecke'
    if(row)button.append(badge(row.code))
    else button.insertAdjacentHTML('beforeend',icon('pin'))
    button.append(label(title))
    button.insertAdjacentHTML('beforeend',icon('chevron'))
    button.title=(row?row.id+' · ':'')+title
    button.setAttribute('aria-label',button.title+' · Linie wählen')
  }}
}


import {stations} from '../network/network.js'
import {stationName,searchStations,matchStation,departures} from './visits.js'
import {paintStyle} from '../network/line-colors.js'

// All three station fields use the same search, including aliases like
// "Hbf" and "Bretten Bf". Do not depend on the platform's datalist UI.
export function stationField(id,list,title,placeholder='Station oder Ort eingeben'){
  return `<input id="${id}" type="search" role="combobox" aria-controls="${list}" aria-expanded="false"
    aria-autocomplete="list" aria-label="${title}" placeholder="${placeholder}" autocomplete="off" spellcheck="false">
    <div id="${list}" class="stationResults" role="listbox" aria-label="Gefundene Stationen" hidden></div>`
}

const serving=new Map()
function servingLines(id){
  if(!serving.has(id))serving.set(id,[...new Set(departures(id).map(q=>q.code))])
  return serving.get(id)
}
export function linePlate(code){
  const el=document.createElement('strong')
  el.className='numberPlate'
  el.textContent=code
  el.style.cssText=paintStyle(code)
  return el
}

export function mountStationField(field,{focus,preview,pick,blur,cancel}){
  const list=document.getElementById(field.getAttribute('aria-controls'))
  let found=[],index=-1,original=''
  function hide(){
    list.hidden=true
    field.setAttribute('aria-expanded','false')
    field.removeAttribute('aria-activedescendant')
    index=-1
  }
  function select(id,leave=true){
    hide()
    field.value=stationName(id)
    pick(id)
    if(leave)field.blur()
  }
  function mark(n){
    if(!found.length)return
    index=(n+found.length)%found.length
    Array.from(list.children).forEach((el,i)=>el.setAttribute('aria-selected',String(index===i)))
    const item=list.children[index]
    field.setAttribute('aria-activedescendant',item.id)
    item.scrollIntoView({block:'nearest'})
  }
  function suggest(){
    found=searchStations(field.value)
    index=-1
    field.removeAttribute('aria-activedescendant')
    list.replaceChildren()
    if(!found.length)list.textContent='Keine passende Station'
    for(const [i,id] of found.entries()){
      const row=document.createElement('button')
      row.type='button'
      row.id=(list.id==='matches'?'result':list.id+'Item')+i
      row.setAttribute('role','option')
      row.setAttribute('aria-selected','false')
      row.tabIndex=-1
      const title=document.createElement('span')
      title.textContent=stationName(id)
      const meta=document.createElement('small')
      if(stations[id].technical)meta.textContent='Betriebshalt'
      else{
        const codes=servingLines(id)
        for(const code of codes.slice(0,3))meta.append(linePlate(code))
        if(codes.length>3)meta.append('+'+(codes.length-3))
      }
      row.append(title,meta)
      row.onmousedown=e=>e.preventDefault()
      row.onclick=()=>select(id)
      list.append(row)
    }
    field.setAttribute('aria-expanded','true')
    list.hidden=false
    list.scrollTop=0
  }
  field.onfocus=()=>{
    original=field.value
    field.select()
    focus?.()
  }
  field.oninput=()=>{
    preview(matchStation(field.value))
    suggest()
  }
  field.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Escape'&&!list.hidden){
      e.preventDefault()
      e.stopPropagation()
      hide()
      field.value=original
      cancel(matchStation(original))
    }else if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      if(list.hidden)suggest()
      mark(index<0?(e.key==='ArrowDown'?0:found.length-1):index+(e.key==='ArrowDown'?1:-1))
    }else if(e.key==='Enter'||(e.key==='Tab'&&index>=0)){
      const id=found[index]||matchStation(field.value)||(!list.hidden&&found[0])
      if(e.key==='Enter')e.preventDefault()
      if(id)select(id,e.key==='Enter')
    }
  }
  field.onblur=()=>{
    hide()
    const exact=matchStation(field.value)
    if(exact)field.value=stationName(exact)
    blur?.(exact)
  }
  return hide
}

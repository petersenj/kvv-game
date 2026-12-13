import {routeProfile,locationAt,adjacentStop} from './route-profile.js'

const number=(n,d=0)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d})
const signed=n=>Math.abs(n)<.5?'0':(n>0?'+':'−')+number(Math.abs(n))
const distance=(s,length)=>length<2000?number(s)+' m':number(s/1000,2)+' km'
const chevron=right=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="'+(right?'M9 5l7 7-7 7':'M15 5l-7 7 7 7')+'"/></svg>'

// A separate strip keeps the map at its own scale. The vertical scale
// adapts to both a level city tram and the ascent into the Black Forest.
export function mountProfile(element,button,locate){
  const strip=document.createElement('section')
  strip.id='heightProfile'
  strip.setAttribute('aria-label','Höhenprofil der Strecke')
  strip.hidden=true
  strip.innerHTML=`<div class="sectionHead">
    <button aria-label="Voriger Halt">${chevron(false)}</button><button aria-label="Nächster Halt">${chevron(true)}</button>
    <div class="sectionCall"><b></b><span></span></div>
    <div class="sectionGain"><small>Höhe ab Start</small><b></b></div>
    <div class="sectionGrade"><small>Neigung</small><b></b></div></div>
    <canvas tabindex="0" role="slider" aria-label="Position auf der Strecke" aria-valuemin="0"
      aria-description="Pfeiltasten wechseln den Halt. Mit Umschalt und Pfeiltaste in kleinen Schritten fahren."></canvas>`
  element.appendChild(strip)
  const [prev,next]=strip.querySelectorAll('button')
  const call=strip.querySelector('.sectionCall b'),km=strip.querySelector('.sectionCall span')
  const gain=strip.querySelector('.sectionGain b'),grade=strip.querySelector('.sectionGrade b')
  const canvas=strip.querySelector('canvas'),ctx=canvas.getContext('2d')
  const layer=document.createElement('canvas'),base=layer.getContext('2d')
  button.setAttribute('aria-controls',strip.id)
  button.setAttribute('aria-expanded','false')
  button.setAttribute('aria-pressed','false')
  let selected,choice,model,position,ready=false,open=false,drag,task=0,w,h,scale,lo,hi,x0,x1
  const toX=s=>x0+(x1-x0)*s/model.length
  const toY=y=>7+(h-26)*(hi-y)/(hi-lo)

  function paint(){
    if(!model||strip.hidden||!canvas.clientWidth)return
    const ratio=Math.min(3,window.devicePixelRatio||1)
    w=canvas.clientWidth;h=canvas.clientHeight
    x0=w>440?53:48;x1=w-14
    layer.width=canvas.width=Math.round(w*ratio)
    layer.height=canvas.height=Math.round(h*ratio)
    scale=canvas.width/w
    base.setTransform(scale,0,0,scale,0,0)
    base.textBaseline='middle'
    base.font='550 '+(w>440?11:10)+'px Inter, sans-serif'
    const range=Math.max(8,model.max-model.min)
    const step=[1,2,5,10,20,25,50,75,100,150,200,250,500].find(v=>v>=range/(h>90?4:2.4))||500
    lo=Math.floor(model.min/step)*step
    hi=Math.ceil(model.max/step)*step
    while(hi-lo<6){lo-=step;hi+=step}
    base.textAlign='right'
    for(let i=lo;i<=hi;i+=step){
      if(i!==lo&&i!==hi&&i!==0&&toY(i)-toY(i+step)<13)continue
      const y=toY(i)
      base.fillStyle=i?'#9eb1bf':'#f3f5f4'
      base.fillText(signed(i)+' m',x0-6,y)
      base.fillStyle=i?'#aabed523':'#b3c2d366'
      base.fillRect(x0,y,x1-x0,1)
    }
    const last=Math.max(1,Math.floor(w/120))
    const segment=[25,50,100,200,500,1000,2000,5000,10000,20000,25000,50000,100000].find(v=>v>model.length/(last+1))||100000
    base.textAlign='left'
    const caption=s=>model.length>=2000?number(s/1000,s%1000?1:0)+' km':number(s)+' m'
    base.fillStyle='#a5b6c1'
    for(let s=0;s<model.length;s+=segment){
      const x=toX(s)
      if(s>0&&x1-x<76)break
      base.fillText(caption(s),x,h-7)
      base.fillStyle='#bbd4df21'
      base.fillRect(x,7,1,h-25)
      base.fillStyle='#a5b6c1'
    }
    base.textAlign='right'
    base.fillText(caption(model.length),x1,h-7)
    const gradient=base.createLinearGradient(0,0,0,h-19)
    gradient.addColorStop(0,'#69cdd0a6');gradient.addColorStop(1,'#44b0be13')
    const line=new Path2D()
    for(const p of model.points)line.lineTo(toX(p.s),toY(p.h))
    const area=new Path2D(line)
    area.lineTo(x1,h-19);area.lineTo(x0,h-19);area.closePath()
    base.fillStyle=gradient;base.fill(area)
    base.strokeStyle='#7ed6d8';base.lineJoin='round';base.lineWidth=1.75;base.stroke(line)
    const gap=Math.min(10,Math.max(4,w/model.calls.length*.48))
    let lastX=-100
    for(const p of model.calls){
      const x=toX(p.s)
      if(p.s<model.length&&x-lastX<gap)continue
      lastX=x
      base.beginPath();base.arc(x,toY(p.h),gap<7?1.65:2.35,0,Math.PI*2)
      base.fillStyle='#172836';base.fill()
      base.strokeStyle='#e2f5f7';base.lineWidth=1.25;base.stroke()
    }
    render()
  }

  function render(){
    if(!model||!position||!w||strip.hidden)return
    ctx.setTransform(1,0,0,1,0,0)
    if(w)ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(layer,0,0)
    ctx.setTransform(scale,0,0,scale,0,0)
    const x=toX(position.s),y=toY(position.h)
    ctx.fillStyle='#ffce31';ctx.fillRect(x-.8,1,1.6,h-17)
    ctx.beginPath();ctx.arc(x,y,5.25,0,2*Math.PI)
    ctx.fill();ctx.strokeStyle='#14222b';ctx.lineWidth=2;ctx.stroke()
  }
  function select(p){
    position=p
    call.textContent=p.name||'Vor '+p.next.name
    call.title=call.textContent
    km.textContent=distance(p.s,model.length)
    gain.textContent=signed(p.h)+' m'
    grade.textContent=signed(p.grade)+' ‰'
    canvas.setAttribute('aria-valuenow',String(Math.round(p.s)))
    canvas.setAttribute('aria-valuetext',[km.textContent,call.textContent,gain.textContent+' ab Start',grade.textContent].join(' · '))
    prev.disabled=p.s===0;next.disabled=p.s===model.length
    locate(p);render()
  }
  function jump(direction){
    if(model)select(adjacentStop(model,position.s,direction))
  }
  prev.onclick=()=>jump(-1);next.onclick=()=>jump(1)
  function scrub(e){
    if(!model||!w)return
    const s=(e.clientX-canvas.getBoundingClientRect().left-x0)/(x1-x0)*model.length
    select(locationAt(model,s,(e.pointerType==='touch'?6:3)*model.length/(x1-x0)))
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag!==undefined)return
    drag=e.pointerId
    canvas.setPointerCapture(drag)
    scrub(e)
  }
  canvas.onpointermove=e=>{if(e.pointerId===drag||e.pointerType==='mouse'&&!e.buttons)scrub(e)}
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{if(e.pointerId===drag)drag=undefined}
  canvas.onkeydown=e=>{
    if(!model)return
    const direction={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key]
    if(e.key==='Home')select(model.calls[0])
    else if(e.key==='End')select(model.calls.at(-1))
    else if(direction&&e.shiftKey)select(locationAt(model,position.s+direction*25))
    else if(direction)jump(direction)
    else return
    e.preventDefault();e.stopPropagation()
  }
  function sync(){
    const visible=open&&!!choice
    strip.hidden=!visible
    button.hidden=!choice
    button.setAttribute('aria-expanded',String(visible))
    button.setAttribute('aria-pressed',String(visible))
    element.classList.toggle('hasProfile',visible)
    clearTimeout(task)
    if(!visible){locate(null);return}
    if(selected===choice.key&&model){
      select(position);paint()
      return
    }
    selected=undefined
    model=undefined;position=undefined
    locate(null)
    call.textContent='Höhenprofil'
    km.textContent=gain.textContent=grade.textContent='…'
    prev.disabled=next.disabled=true
    ctx.clearRect(0,0,canvas.width,canvas.height)
    // Debounce hover previews so rapidly scanning the board never
    // constructs all intermediate alignments.
    task=setTimeout(()=>{
      model=routeProfile(choice.service(),choice.free)
      selected=choice.key
      canvas.setAttribute('aria-valuemax',String(model.length))
      paint();select(model.calls[0])
    },choice.preview?150:0)
  }
  button.onclick=()=>{open=!open;sync()}
  const observer=new ResizeObserver(paint)
  observer.observe(canvas)
  return {
    update(next){
      if(ready&&next?.key===choice?.key)return
      ready=true;choice=next;sync()
    },
    destroy(){clearTimeout(task);observer.disconnect();strip.remove();element.classList.remove('hasProfile')}
  }
}

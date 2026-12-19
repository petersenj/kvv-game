import { clamp } from '../../shared/math.js'

// Keep the cab's spring-loaded controller independent of held keys. A cancelled
// pointer, loading pause or camera change must never leave a traction request.
export function cabInput(canvas,tip,api){
  let active,last
  const {world}=api
  function pick(e){
    if(world.mode!==1||!world.cab.group.visible||!api.enabled())return
    const box=canvas.getBoundingClientRect()
    return world.cab.pick(world.cam,2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height)
  }
  function show(e,text){
    tip.hidden=!text
    canvas.style.cursor=text?active?.id==='lever'?'grabbing':last?.id==='lever'?'ns-resize':'pointer':''
    if(!text)return
    if(tip.textContent!==text)tip.textContent=text
    tip.style.left=clamp(e.clientX,tip.offsetWidth/2+6,canvas.clientWidth-tip.offsetWidth/2-6)+'px'
    tip.style.top=Math.max(5,e.clientY-(e.pointerType==='touch'?78:46))+'px'
  }
  function cancel(){
    if(active)world.cab.group.userData.pressed=null
    active=last=null
    api.effort(null)
    show(null,'')
  }
  function down(e){
    if(active)return true
    if(e.button!==0)return false
    const control=pick(e)
    if(!control)return false
    last=control
    active={...control,pointer:e.pointerId,x0:e.clientX,y0:e.clientY}
    canvas.setPointerCapture(e.pointerId)
    world.cab.group.userData.pressed=control.id
    show(e,control.title)
    if(control.id==='lever')api.effort(0)
    if(control.id==='emergency')api.run(control.id)
    return true
  }
  function move(e){
    if(!active){
      last=e.pointerType==='touch'?null:pick(e)
      show(e,last?.title)
      return false
    }
    if(active.pointer!==e.pointerId)return true
    if(active.id==='lever'){
      const d=active.y0-e.clientY
      const amount=Math.sign(d)*clamp((Math.abs(d)-5)/Math.min(96,canvas.clientHeight*.16),0,1)
      api.effort(amount)
      show(e,amount?(amount>0?'Fahren':'Bremsen')+' · '+Math.round(Math.abs(amount)*100)+' %':'Nullstellung')
    }else if(Math.hypot(active.x0-e.clientX,active.y0-e.clientY)>12){
      active.cancelled=true
      world.cab.group.userData.pressed=null
      show(null,'')
    }
    return true
  }
  function up(e){
    if(!active||active.pointer!==e.pointerId)return
    const {id,cancelled}=active
    const fire=!cancelled&&id!=='lever'&&id!=='emergency'&&pick(e)?.id===id
    cancel()
    if(fire)api.run(id)
  }
  canvas.addEventListener('pointerleave',()=>{if(!active)show(null,'')})
  canvas.addEventListener('pointerup',up)
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
    if(active?.pointer===e.pointerId)cancel()
  })
  return {down,move,cancel,pick}
}

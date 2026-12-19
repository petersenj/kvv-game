import { S,canvas,decal,tint } from '../../rendering/geometry.js'

// Everything except the lettering is part of the tile's two shared meshes.
// Width and height describe the entire opening, including its metal frame.
export function screen(f,x,b,t,w,panes,rails,frame,lit=false,d=.052){
  const y=(b+t)/2,h=t-b
  if(h<.1||w<.12)return
  f.rect(x,y,w,h,d-.009,0x202327)
  f.rect(x,y,w-.09,h-.078,d,0x27383b,lit?S.light:S.window)
  for(let i=0;i<=panes;i++){
    const edge=i===0||i===panes
    f.rect(x+(i/panes-.5)*(w-.067),y,edge?.069:.043,h,d+.022,frame,S.paint)
  }
  for(const z of [b+.033,...rails,t-.033])if(z>=b&&z<=t)f.rect(x,z,w,.066,d+.024,frame,S.paint)
}

export function pairedDoor(f,x,w,height,frame=0x505150,d=.099,overlay=false){
  if(overlay){
    for(const k of [-.5,0,.5])f.ledge(x+k*w,height/2,.081,height,d+.027,frame,S.steel,.053)
    for(const y of [2.41,height-.064])f.ledge(x,y,w,.118,d+.03,frame,S.steel,.053)
    for(let i=0;i<13;i++)f.rect(x+(i-6)*w/14,1.53,.115,.069,d+.049,0xcbccc8)
  }else screen(f,x,.101,height,w,2,[.31,Math.min(2.42,height-.24)],frame,true,d)
  f.rect(x,.19,w,.18,d+.031,frame,S.steel)
  for(const sign of [-1,1])f.ledge(x+sign*.118,1.19,.033,.51,d+.091,0xd7d5c9,S.steel,d+.02)
}

// The local wall frame has positive depth toward the observer.
export function visor(f,x,y,w,depth,color,stays=0){
  const {ledge,at,batch}=f
  ledge(x,y,w,.132,depth,color,S.steel)
  ledge(x,y+.074,w+.045,.042,depth+.024,tint(color,1.23),S.steel,.12)
  if(stays){
    const step=w/stays
    for(let i=0;i<stays;i++){
      const u=x+(i+.5-stays/2)*step
      batch.bar(at(u,y+.076,depth-.08),at(u,y+1.53,.087),.025,0x535550,S.steel,5)
    }
  }
  const n=Math.max(1,Math.floor(w/3.5)),pitch=w/n
  for(let i=0;i<n;i++){
    const u=x+(i+.5-n/2)*pitch,d=depth*.7
    batch.quad(at(u-.57,y-.068,d),at(u+.57,y-.068,d),
      at(u+.57,y-.068,d+.15),at(u-.57,y-.068,d+.15),0xffefd0,S.light)
  }
}

// A locally typeset, enamelled station marker. No image assets or network.
export function stationMark(root,f,x,y,w,d=.25,brass=false){
  const h=w*.69
  f.ledge(x,y,w+.042,h+.042,d,0xf5f2e7,S.paint,Math.max(.015,d-.17))
  if(typeof document==='undefined')return
  const texture=canvas(192,132,(ctx,width,height)=>{
    ctx.fillStyle='#fffcf4'
    ctx.fillRect(0,0,width,height)
    const enamel=brass?'#795125':'#df1624'
    ctx.fillStyle=enamel
    ctx.beginPath()
    ctx.roundRect(2,2,width-4,height-4,17)
    ctx.fill()
    ctx.fillStyle='#fffcf4'
    ctx.beginPath()
    ctx.roundRect(16,16,width-32,height-32,5)
    ctx.fill()
    ctx.fillStyle=enamel
    ctx.font='900 119px Arial, sans-serif'
    ctx.textAlign='center'
    ctx.fillText('DB',width/2,109,144)
  })
  decal(root,texture,f.at(x,y,d+.006),w,h,f.yaw,0,false)
}

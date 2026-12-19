import { clampToStart as clamp } from '../../shared/math.js'
import {geography} from './map-basemap.js'
import {mapOrigin} from './map-tracks.js'
import {nearbyRails} from './map-station.js'
import {drawAccess,hitAccess} from './map-access.js'

const yellow='#ffcc32',teal='#74e0db',ink='#0b1621'
const norm=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const overlaps=(a,b,pad)=>a.x+a.w+pad>b.x && b.x+b.w+pad>a.x && a.y+a.h+pad>b.y && b.y+b.h+pad>a.y
const at=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const fonts=(size,weight=700)=>weight+' '+size+'px Inter, system-ui, sans-serif'

// An isotropic rotation keeps measured distances correct. Align the long
// axis with the display by default, with a separate north-up option.
function axes(plan,angle){
  const [ox,oz]=plan.origin,c=Math.cos(angle),s=Math.sin(angle)
  const project=([x,z])=>[(x-ox)*c+(z-oz)*s,(z-oz)*c-(x-ox)*s]
  const world=(u,v)=>[ox+u*c-v*s,oz+u*s+v*c]
  return {project,world,c,s}
}
export const stationMax=21
export function transferView(before,after,view){
  const location=axes(before,view.angle).world(view.x,view.y)
  const [x,y]=axes(after,view.angle).project(location)
  return {...view,x,y}
}
export function stationView(plan,w,h,north,access=false){
  const angle=north?0:plan.angle
  const {project}=axes(plan,angle)
  const pts=(access?[...plan.access.flatMap(item=>item.ring),...plan.train,
    ...plan.platforms.filter(p=>p.active).flatMap(p=>p.ring)]:plan.fit).map(project)
  const us=pts.map(p=>p[0]),vs=pts.map(p=>p[1])
  const a=Math.min(...us),b=Math.max(...us),d=Math.min(...vs),e=Math.max(...vs)
  const left=w<360?13:24,right=w<360?47:63
  const top=h<230?45:61,bottom=h<230?32:44
  const z=Math.min(8,Math.max(64,w-left-right)/(b-a+18),Math.max(50,h-top-bottom)/(e-d+12))
  return {x:(a+b+(right-left)/z)*.5,y:(d+e+(bottom-top)/z)*.5,z,angle,access}
}
export function focusAccess(plan,view,item,w,h){
  const [x,y]=axes(plan,view.angle).project(item.anchor)
  const z=Math.min(stationMax,Math.max(view.z,Math.min(w/58,h/29)))
  const yShift=h<170?h*.5-61:-8
  return {...view,x:x+15/z,y:y+yShift/z,z}
}

function path(lines,polygon=false){
  const p=new Path2D()
  for(const line of lines){
    p.moveTo(...line[0])
    for(let i=1;i<line.length;i++)p.lineTo(...line[i])
    if(polygon)p.closePath()
  }
  return p
}
function line(ctx,p,colour,width){
  ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.stroke(p)
}
function fill(ctx,p,colour){
  ctx.fillStyle=colour;ctx.fill(p)
}
function rect(ctx,x,y,w,h,r,colour){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=colour;ctx.fill()
}
function grid(ctx,w,h,{x,y,z}){
  const k=Math.pow(10,Math.floor(Math.log10(72/z)))
  const size=([5,2,1].find(n=>n*k*z<=72)||1)*k*z
  const p=new Path2D()
  for(let u=(w/2-x*z)%size;u<w;u+=size){p.moveTo(u,0);p.lineTo(u,h)}
  for(let v=(h/2-y*z)%size;v<h;v+=size){p.moveTo(0,v);p.lineTo(w,v)}
  line(ctx,p,'#8dc1dc0d',1)
}

// Maintain the separation of the two rails at close zoom without making
// a distant yard a solid block. All dimensions below are in screen pixels.
function rails(ctx,lines,z,colour,background){
  if(!lines.length)return
  const p=path(lines)
  const gauge=1.51*z
  const bright=background?'#597488':colour
  const size=background?1:1.55
  ctx.lineCap='butt'
  if(gauge<3){
    line(ctx,p,ink,Math.min(3.2,1.35*z+.66))
    line(ctx,p,bright,Math.min(size,Math.max(.74,1.26*z)))
    ctx.lineCap='round'
    return
  }
  line(ctx,p,'#0c1825',gauge+Math.min(3.8,z))
  if(gauge>6.2&&!background){
    ctx.setLineDash([Math.min(2.4,.24*z),Math.min(7,.47*z)])
    ctx.lineCap='butt'
    line(ctx,p,'#3b4e5e',2.45*z)
    ctx.setLineDash([])
  }
  const r=Math.max(size*.75,z*.102)
  line(ctx,p,bright,gauge+r)
  line(ctx,p,'#1a2835',gauge-r)
  ctx.lineCap='round'
}
function platform(ctx,p,z,screen,selected){
  const ring=path([p.ring.map(screen)],true)
  const active=p.active
  fill(ctx,ring,active?'#836c3e':'#587387')
  line(ctx,ring,active?'#e4be61':'#a3bbcc',Math.min(1.2,.36*z))
  const near=[],far=[]
  for(const edge of p.edges){
    const active=edge.ref?edge.ref===selected:p.active
    ;(active?near:far).push(edge.points.map(screen))
  }
  if(far.length)line(ctx,path(far),'#d0e0e9',Math.min(1.5,.46*z))
  if(near.length)line(ctx,path(near),'#ffdf78',Math.min(2.4,.51*z))
  if(z>3&&p.edges.length){
    ctx.save()
    ctx.clip(ring)
    const band=path(near.concat(far))
    line(ctx,band,active?'#ffdf782c':'#d7edff30',1.44*z)
    ctx.setLineDash([z*.075,z*.18])
    line(ctx,band,'#0e1e2b38',1.4*z)
    ctx.restore()
  }
}

function amenities(ctx,plan,screen,z){
  const shelters=path(plan.roofs.map(r=>r.map(screen)),true)
  fill(ctx,shelters,'#273d4f99')
  line(ctx,shelters,'#b4cfdd',Math.min(1,.34*z))
  if(z>1.6)for(const ramp of plan.ramps){
    const [a,b,c,d]=ramp.map(screen)
    fill(ctx,path([[a,b,c,d]],true),'#bdd5da42')
    const tip=at(at(b,c,.5),at(a,d,.5),.19)
    line(ctx,path([[at(a,d,.15),tip,at(a,d,.85)]]),'#e7f2ef',Math.min(1.16,.22*z))
  }
  const steps=new Path2D()
  for(const stair of plan.stairs){
    const [a,b,c,d]=stair.map(screen)
    const ring=path([[a,b,c,d]],true)
    fill(ctx,ring,'#263f52')
    line(ctx,ring,'#b5cad7',Math.min(1.24,.24*z))
    const n=Math.floor(norm(a,b)/Math.max(2.9,z*.38))
    for(let i=1;i<n;i++){
      steps.moveTo(...at(a,b,i/n));steps.lineTo(...at(d,c,i/n))
    }
  }
  line(ctx,steps,'#8da5b7',.96)
  for(const lift of plan.lifts){
    const points=lift.map(screen),ring=path([points],true)
    fill(ctx,ring,'#194966');line(ctx,ring,'#86d2eb',Math.max(.88,z*.155))
    if(z>4.5)line(ctx,path([[points[0],points[2]],[points[1],points[3]]]),'#87cfe6',.82)
  }
  for(const p of plan.poles){
    const [x,y]=screen(p)
    ctx.beginPath();ctx.arc(x,y,4.2,0,Math.PI*2);ctx.fillStyle='#ffdd67';ctx.fill()
  }
}

function junctions(ctx,items,screen,z,w,h){
  const diamonds=new Path2D(),ends=new Path2D()
  const r=clamp(1.54*z,2.1,4.5)
  for(const p of items.switches){
    const [x,y]=screen(p)
    if(x<-6||y<-6||x>w+6||y>h+6)continue
    diamonds.moveTo(x,y-r);diamonds.lineTo(x+r,y)
    diamonds.lineTo(x,y+r);diamonds.lineTo(x-r,y);diamonds.closePath()
  }
  line(ctx,diamonds,'#121f2b',1.8)
  fill(ctx,diamonds,'#dcdfed')
  for(const pair of items.buffers){
    const [a,b]=pair.map(screen),r=clamp(1.15*z,2.55,13)
    const t=r/(norm(a,b)||1),dx=(b[0]-a[0])*t,dy=(b[1]-a[1])*t
    ends.moveTo(a[0]-dy,a[1]+dx);ends.lineTo(a[0]+dy,a[1]-dx)
  }
  line(ctx,ends,ink,4)
  line(ctx,ends,'#ff887d',2.2)
}

function movement(ctx,plan,screen,z){
  const route=plan.route.map(screen),running=path([route])
  const width=clamp(1.06*z,2.45,7.2)
  line(ctx,running,'#422f13a8',width+2.6)
  line(ctx,running,yellow,width)
  const arrows=new Path2D()
  let gap=clamp(17*z,36,74)
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],len=norm(a,b)
    if(!len)continue
    while(gap<len){
      const [x,y]=at(a,b,gap/len)
      const u=(b[0]-a[0])/len,v=(b[1]-a[1])/len
      const r=clamp(width*.74,3.8,5.4)
      arrows.moveTo(x+r*1.25*u,y+r*1.25*v)
      arrows.lineTo(x-r*(u+v),y+r*(u-v))
      arrows.lineTo(x-r*(u-v),y-r*(u+v))
      arrows.closePath()
      gap+=110
    }
    gap-=len
  }
  line(ctx,arrows,'#503a09',2.5)
  fill(ctx,arrows,yellow)
  const train=plan.train.map(screen)
  const body=path([train.slice(1,-1)]),thickness=Math.max(5.1,z*2.54)
  line(ctx,body,ink,thickness+2.1)
  line(ctx,body,'#ffefc1',thickness)
  line(ctx,body,'#ffbf2c',thickness*.77)
  const roof=new Path2D(),joints=new Path2D()
  const n=train.length-1
  for(const i of [1,Math.round(n*.34),Math.round(n*.66),n-1]){
    const p=train[i],a=train[i-1],b=train[i+1]
    const q=.49*thickness/(norm(a,b)||1),dx=(b[1]-a[1])*q,dy=(a[0]-b[0])*q
    const ends=i===1||i===n-1,marks=ends?roof:joints
    marks.moveTo(p[0]+dx,p[1]+dy);marks.lineTo(p[0]-dx,p[1]-dy)
  }
  ctx.lineCap='butt'
  line(ctx,roof,'#283343',Math.max(1.1,z*.91))
  line(ctx,joints,'#6b4c29',Math.max(.94,z*.34))
  if(z>2.65){
    const top=path([train.slice(4,8),train.slice(n-7,n-3)])
    line(ctx,top,'#9b7319',1.51*z)
    line(ctx,top,'#c7c7b9',1.29*z)
    ctx.setLineDash([z*.18,z*.43])
    line(ctx,top,'#778180',1.16*z)
    ctx.setLineDash([])
    const [x,y]=train[Math.floor(n*.5)],dir=train.at(-1),start=train[0]
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(Math.atan2(dir[1]-start[1],dir[0]-start[0]))
    ctx.scale(z,z)
    line(ctx,path([[[-1.95,0],[0,.49],[1.9,0],[0,-.49],[-1.95,0]],
      [[1.9,-.9],[1.9,.9]]]),'#72532c',.16)
    ctx.restore()
  }
  ctx.lineCap='round'
  return train
}

function legend(ctx,w,h,multi,lim){
  const items=[[yellow,'Fahrweg'],...(multi?[[teal,'Wählbar']]:[]),['#bccfde','Bahnsteig'],['#dcdfed','Weiche']]
  ctx.font=fonts(w<500?10:11,580)
  for(const item of items)item.push(Math.ceil(ctx.measureText(item[1]).width+29))
  let size=7+items.reduce((s,t)=>s+t[2],0)
  while(size+lim>w-14&&items.length)size-=items.pop()[2]
  if(!items.length)return
  let x=w-size-9,y=h-20
  rect(ctx,x,h-31,size,22,6,'#0b141fef')
  x+=9
  for(const [color,text,length] of items){
    if(text==='Weiche'){
      fill(ctx,path([[[x+5,y-4],[x+9,y],[x+5,y+4],[x+1,y]]],true),color)
    }else if(text==='Fahrweg')line(ctx,path([[[x,y],[x+10,y]]]),color,3)
    else rect(ctx,x,y-3.5,10,7,1.45,color)
    ctx.fillStyle='#d5e0ec';ctx.fillText(text,x+15,y+.5)
    x+=length
  }
  return {x:w-size-9,y:h-31,w:size,h:22}
}

// The badge for a running track can fall anywhere on its surveyed length.
// Arrange parallel tracks in their physical order, even when two numbers
// share the same island. Put short stub tracks on their own length.
function badgeTargets(items,w,h,train,dh,[tabs,zoom]){
  const first=train[0],last=train.at(-1)
  const axis=Math.abs(first[0]-last[0])>=Math.abs(first[1]-last[1])?0:1
  const length=axis?h:w,middle=length*.48
  const lanes=[]
  for(const item of items){
    const p=item.paths.flat()
    const along=p.map(q=>q[axis])
    const min=Math.max(0,Math.min(...along)),max=Math.min(length,Math.max(...along))
    let best=Infinity
    for(const points of item.paths)for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      const t=clamp((middle-a[axis])/(b[axis]-a[axis]||1),0,1)
      const q=at(a,b,t),gap=Math.abs(q[axis]-middle)
      if(gap<best){best=gap;item.centre=q[1-axis]}
    }
    item.target=(min+max)*.5
    if(min<middle&&max>middle)lanes.push(item)
  }
  lanes.sort((a,b)=>a.centre-b.centre)
  const n=lanes.length
  if(n<2)return axis
  const top=lanes[0].centre,bottom=lanes[n-1].centre
  const slots=Math.ceil(n/2)
  const spread=length*.57
  const dense=n>6
  const rows=dense&&spread/(n-1)<33&&!axis
  for(let i=0;i<n;i++){
    const item=lanes[i]
    if(rows){
      const above=i<slots
      const right=(above?zoom.x:w)-dh
      const stride=Math.min(56,(right-20)/(slots-1))
      const start=Math.min(right-stride*(slots-1),middle-stride*(slots-1)*.5)
      item.target=start+stride*(i%slots)
      item.row=above?Math.max(tabs.y+tabs.h+dh*.5+5,top-dh-3):Math.min(h-36-dh*.5,bottom+dh+3)
    }else if(dense){
      item.target=length*.52+spread*(i/(n-1)-.5)
    }else if((bottom-top)/(n-1)<dh+6){
      const step=Math.min(75,length*.46/(n-1))
      item.target=middle+step*(i-(n-1)*.5)
    }
  }
  return axis
}

// Generate candidates along the visible rail only. The rectangles also
// serve as the hit targets for mouse, touch and keyboard focus.
function trackLabels(ctx,plan,screen,z,w,h,blocked,train,hover){
  const items=new Map(),labels=[],hits=[]
  for(const track of plan.tracks){
    const {ref}=track
    if(!items.has(ref))items.set(ref,{ref,available:plan.refs.length>1&&plan.refs.includes(ref),selected:ref===plan.selected,paths:[]})
    items.get(ref).paths.push(track.points.map(screen))
  }
  const ordered=[...items.values()].sort((a,b)=>Number(b.selected)-Number(a.selected)||
    Number(b.available)-Number(a.available)||a.ref.localeCompare(b.ref,'de',{numeric:true}))
  const compact=w<440||h<246,dense=ordered.length>6
  const dh=compact?19:22
  const axis=badgeTargets(ordered,w,h,train,dh,blocked)
  ctx.font=fonts(compact?11.8:13,740)
  const margin=Math.max(3,1.35*z)
  const nearTrain=rect=>train.some(([x,y])=>x>rect.x-margin&&x<rect.x+rect.w+margin&&y>rect.y-margin&&y<rect.y+rect.h+margin)
  for(const item of ordered){
    const {ref,available,paths,row}=item
    const dw=Math.max(dh,Math.ceil(ctx.measureText(ref).width+(compact?11:14)))
    let chosen,score=Infinity
    for(const points of paths){
      let along=0
      const total=points.reduce((d,p,i)=>i?d+norm(p,points[i-1]):d,0)
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],len=norm(a,b)
        if(available)hits.push({a,b,item})
        const n=Math.max(1,Math.ceil(len/6))
        for(let j=0;j<=n;j++){
          const [x,y]=at(a,b,j/n)
          if(x<0||y<0||x>w||y>h)continue
          const t=(along+j*len/n)/(total||1)
          const px=Math.round(x-dw/2),py=Math.round(y-dh/2)
          const base=Math.abs((axis?y:x)-item.target)+Math.abs(t-.5)*8+Math.max(0,22-total)
          const shifts=dense?[0,-dh-4,dh+4]:[0,-dh-7,dh+7,-dh*2-3,dh*2+3]
          if(row!==undefined){
            const box={x:Math.round(item.target-dw/2),y:Math.round(row-dh/2),w:dw,h:dh}
            if(base<score&&box.x>=4&&box.x+dw<w-4&&!nearTrain(box)&&!blocked.some(b=>overlaps(box,b,3))){
              chosen={...box,item,x0:x,y0:y,leader:true}
              score=base
            }
          }
          for(const dy of shifts){
            const cost=base+(row!==undefined?400:0)+Math.abs(dy)*9
            if(cost>=score)continue
            const box={x:px,y:py+dy,w:dw,h:dh}
            if(px<4||box.y<4||px+dw>w-4||box.y+dh>h-4||nearTrain(box)||blocked.some(b=>overlaps(box,b,4)))continue
            chosen={...box,item,x0:x,y0:y,leader:!!dy}
            score=cost
          }
        }
        along+=len
      }
    }
    if(!chosen)continue
    labels.push(chosen);blocked.push(chosen)
  }
  for(const r of labels){
    const {x,y,w,h,item,x0,y0,leader}=r
    if(!leader)continue
    const p=path([[[x0,y0],[x+w/2,y+h/2]]])
    line(ctx,p,ink,3.3);line(ctx,p,item.selected?yellow:'#b6cadd',1.25)
  }
  ctx.textAlign='center'
  for(const r of labels){
    const {x,y,w,h,item}=r
    const {ref,selected,available}=item
    const focus=hover?.ref===ref
    const color=selected?yellow:available?teal:'#cedce6'
    const solid=selected||focus
    rect(ctx,x-1.6,y-1.6,w+3.2,h+3.2,7,ink)
    rect(ctx,x,y,w,h,5.6,color)
    if(!solid)rect(ctx,x+1.15,y+1.15,w-2.3,h-2.3,4.45,available?'#173743':'#1c2a38')
    ctx.fillStyle=solid?ink:color
    ctx.fillText(ref,x+w/2,y+h/2+.63)
  }
  ctx.textAlign='left'
  const platforms=[]
  if(plan.refs.length>1){
    for(const p of plan.platforms){
      const edges=p.edges.map(e=>({item:items.get(e.ref),points:e.points.map(screen)}))
      if(edges.some(e=>e.item?.available))platforms.push({ring:p.ring.map(screen),edges})
    }
  }
  return {labels,hits,platforms}
}

export function paintStation(ctx,w,h,plan,view,controls,hover,scaleBar){
  const {x,y,z,angle}=view
  const {project,world,c,s}=axes(plan,angle)
  const screen=p=>{
    const [u,v]=project(p)
    return [w/2+(u-x)*z,h/2+(v-y)*z]
  }
  const [cx,cz]=world(x,y)
  const width=Math.abs(w*c)+Math.abs(h*s),height=Math.abs(h*c)+Math.abs(w*s)
  ctx.save()
  ctx.fillStyle='#101e2b';ctx.fillRect(0,0,w,h)
  ctx.save()
  ctx.translate(w/2,h/2);ctx.rotate(-angle);ctx.translate(-width/2,-height/2)
  geography(ctx,width,height,{x:(cx-mapOrigin[0])/1000,y:(cz-mapOrigin[1])/1000,z:z*1000},false,view.access)
  ctx.restore()
  grid(ctx,w,h,view)
  if(view.access)ctx.globalAlpha=.48
  let nearby
  if(!plan.underground){
    nearby=nearbyRails(cx,cz,width/(z*2),height/(z*2))
    rails(ctx,nearby.rails.map(row=>row.map(screen)),z,null,true)
  }
  rails(ctx,plan.rails.map(row=>row.map(screen)),z,'#94aec2',false)
  const multi=plan.refs.length>1
  for(const platformShape of plan.platforms)platform(ctx,platformShape,z,screen,plan.selected)
  amenities(ctx,plan,screen,z)
  for(const t of plan.tracks){
    const hovered=hover?.ref===t.ref
    const pick=multi&&plan.refs.includes(t.ref)
    if(pick||t.ref===plan.selected){
      const p=path([t.points.map(screen)])
      if(hovered)line(ctx,p,'#c7ffff42',Math.max(8,2.77*z))
      const colour=t.ref===plan.selected?'#e6ad36':hovered?'#c5ffff':teal
      line(ctx,p,colour,clamp(.65*z,1.42,3.5))
    }
  }
  if(nearby)junctions(ctx,nearby,screen,z,w,h)
  const train=movement(ctx,plan,screen,z)
  junctions(ctx,plan,screen,z,w,h)
  ctx.globalAlpha=1
  const scale=scaleBar(ctx,z*1000,h,w)
  if(view.access){
    const result=drawAccess(ctx,w,h,plan,screen,controls,hover,scale)
    ctx.restore()
    return result
  }
  const key=legend(ctx,w,h,multi,scale.x+scale.w)
  const blocked=[...controls,scale,key].filter(Boolean)
  const result=trackLabels(ctx,plan,screen,z,w,h,blocked,train,hover)
  ctx.restore()
  return {...result,scale,key}
}

function contains([x,y],ring){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside
  }
  return inside
}

export function hitStation(display,{x,y},touch){
  if(!display)return
  for(const b of [display.key,display.scale])if(b&&x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return
  if(display.markers)return hitAccess(display,x,y,touch)
  for(const b of display.labels){
    if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return b.item.available?b.item:null
  }
  let best,dist=touch?15:7
  function test(a,b,item){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1)
    const d=Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)
    if(d<dist){dist=d;best=item}
  }
  for(const p of display.platforms){
    if(!contains([x,y],p.ring))continue
    dist=Infinity
    for(const {points,item} of p.edges)for(let i=1;i<points.length;i++)test(points[i-1],points[i],item)
    return best?.available?best:null
  }
  for(const {a,b,item} of display.hits)test(a,b,item)
  return best
}

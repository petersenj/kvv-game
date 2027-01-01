import {linePaint} from '../../network/line-colors.js'
import {passesStation} from '../../network/calls.js'
// Geographic line diagram. World coordinates are kilometres east and south
// of Karlsruhe's centre. Keep stroke widths and picking distances in CSS pixels.
import {bounds,mapOrigin,networkTracks,selection,tracks} from './map-tracks.js'
import {mountProfile} from './map-profile.js'
import {geography} from './map-basemap.js'
import {stationDiagram} from './map-station.js'
import {paintStation,stationView,stationMax,hitStation,transferView,focusAccess} from './map-station-draw.js'

const yellow='#ffcc32', ink='#0b131e', clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const lineColour=id=>linePaint(id).highlight
const font=(size,weight=600)=>weight+' '+size+'px Inter, system-ui, sans-serif'
const icons={
  slope:'M3 4v16h18M4 16l5-6 4 3 7-9m-4 0h4v4',
  rails:'M8 3 5 21M16 3l3 18M6 6h12M5 10h14M4 15h16M3 20h18',
  stairs:'M2 19h5v-4h5v-4h5V7h5M4 11l7-7m0 5V4H6',
  north:'M12 2 4.5 21l7.5-4 7.5 4L12 2ZM12 3v14',
  city:'M4 20V9l6-3v14m0-16 9 5v11M2 20h20M7 12v1m0 3v1m7-7v1m2 3v1',
  path:'M6 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm17-10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM6 17h9a2.5 2.5 0 0 0 0-5H9a2.5 2.5 0 0 1 0-5h9',
  all:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  locate:'M12 2v3m0 14v3M2 12h3m14 0h3m-3 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  plus:'M5 12h14M12 5v14', minus:'M5 12h14'
}
const icon=name=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
const styles=`
.kvv-map{position:relative;isolation:isolate;width:100%;height:100%;min-height:0;overflow:hidden;background:#101b27;color:#edf4fc;user-select:none;-webkit-user-select:none;touch-action:none}
.kvv-map canvas{position:absolute;inset:0;display:block;width:100%;height:100%;cursor:grab;outline:0;touch-action:none;-webkit-touch-callout:none}
.kvv-map canvas:focus-visible{outline:2px solid #ffcc32;outline-offset:-2px}
.kvv-map .km-group{display:flex;align-items:center;position:absolute;top:10px;left:10px;padding:3px;box-shadow:0 2px 9px #040b1350;border:1px solid #ffffff27;border-radius:11px;background:#0b141ff2;gap:2px}
.kvv-map .km-zoom{flex-direction:column;left:auto;right:10px}
.kvv-map .km-group button{display:flex;align-items:center;justify-content:center;flex:none;gap:6px;min-width:0;width:auto;height:32px;min-height:0;margin:0;padding:0 10px;cursor:pointer;background:transparent;color:#e3eaf3;border:0;border-radius:7px;letter-spacing:-.02em;font:650 12px Inter,system-ui,sans-serif;touch-action:manipulation;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.kvv-map .km-zoom button{height:34px;width:34px;padding:0}
.kvv-map .km-group svg{width:16px;height:16px}
.kvv-map .km-zoom svg{width:20px;height:20px}
.kvv-map .km-group button[aria-pressed=true]{color:#ffda66;background:#ffcc321a}
.kvv-map .km-group button:focus-visible{outline:2px solid #ffcc32;outline-offset:0}
.kvv-map .km-group button:disabled{opacity:.35;cursor:default}
.kvv-map .km-group button:active{background:#ffffff22}
@media(hover:hover){
  .kvv-map .km-group button:enabled:hover{background:#ffffff1a;color:white}
  .kvv-map .km-group button[aria-pressed=true]:enabled:hover{background:#ffcc3228;color:#ffda66}
}
.kvv-map .km-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.kvv-map.km-small .km-group{top:7px;left:7px}
.kvv-map.km-small .km-zoom{left:auto;right:7px}
.kvv-map.km-small .km-group button{gap:4px;padding:0 7px;font-size:11.5px}
.kvv-map.km-small .km-zoom button{padding:0}
.kvv-map.km-small .km-group button.km-access{font-size:0;gap:0;padding:0;width:30px}
.kvv-map.km-tiny .km-group button{font-size:0;gap:0;padding:0;width:30px;height:30px}
.kvv-map.km-small.km-caption .km-group button.km-access{font-size:11px;gap:3px;padding:0 6px;width:auto}
.kvv-map .km-group button[hidden]{display:none}
.kvv-map .km-group .km-north{gap:4px;padding:0 6px;font-size:11px;color:#cbd9e6}
.kvv-map.km-tiny .km-group .km-north{gap:0;padding:0;width:36px;font-size:10px}
`

function network(data) {
  const stations=new Map()
  for(const [id,[name,lat,lon]] of Object.entries(data.stops)){
    stations.set(id,{id,name,u:(lon-8.403)*73,v:(49.009-lat)*111.2,
      lines:new Set(),neighbours:new Set(),terminal:false})
  }
  const paths=networkTracks(data,stations,lineColour)
  for(const [line,ids] of [...Object.entries(data.lines),...Object.entries(data.returns||{})]){
    let prev
    ids.forEach((id,i)=>{
      const s=stations.get(id)
      if(s){
        if(!passesStation(line,id)||id==='k309')s.lines.add(line.split(' ')[0])
        if((!i||i===ids.length-1) && ids.length>2 && !s.terminal)s.terminal=line
        if(prev && prev!==s){
          prev.neighbours.add(s)
          s.neighbours.add(prev)
        }
      }
      prev=s
    })
  }
  const stops=Array.from(stations.values()),surfaceNames=new Map()
  for(const s of stops){
    s.hub=s.neighbours.size>2
    s.short=s.name.replace(/^(Karlsruhe |KA )/,'').split('/')[0].replace(/\s*\([^)]*\)/g,'').trim()
    s.rank=(s.hub?28:0)+(s.terminal?24:0)+Math.min(s.lines.size,8)*2
      +(/Hauptbahnhof| Hbf|^Marktplatz|^Europaplatz|^Durlacher Tor|^Entenfang/.test(s.name)?45:0)
    if(s.id==='ka'||s.id==='eu')s.rank+=44
    if(/^(Bretten|Bruchsal|Rastatt|Baden-Baden) Bahnhof/.test(s.name))s.rank+=54
    s.underground=/[ (]U\)$/.test(s.name)
    if(!s.underground)surfaceNames.set(s.short,(surfaceNames.get(s.short)||0)+1)
    s.central=Math.hypot(s.u,s.v)<5.5
    s.anchor={u:s.u,v:s.v}
    s.routes=Array.from(s.lines)
  }
  // Shared names such as Europaplatz have distinct stops on several
  // streets. Keep their qualifiers whenever zoomed in or picking a trip.
  for(const s of stops){
    if(surfaceNames.get(s.short)>1)s.detail=s.name.split('/')[1]?.trim()
  }
  return {stations,stops,paths}
}

function background(ctx,w,h,{x,y,z}){
  ctx.fillStyle='#111f2c'
  ctx.fillRect(0,0,w,h)
  geography(ctx,w,h,{x,y,z})
  const unit=Math.pow(2,Math.round(Math.log2(52/z)))*z
  ctx.beginPath()
  for(let i=(w/2-x*z)%unit;i<w;i+=unit){ctx.moveTo(i,0);ctx.lineTo(i,h)}
  for(let i=(h/2-y*z)%unit;i<h;i+=unit){ctx.moveTo(0,i);ctx.lineTo(w,i)}
  ctx.strokeStyle='#add7f00a';ctx.lineWidth=1;ctx.stroke()
}

function circle(ctx,x,y,r,colour){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=colour;ctx.fill()
}
function box(ctx,x,y,w,h,r,fill){
  ctx.fillStyle=fill
  ctx.beginPath()
  ctx.moveTo(x+r,y)
  ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r)
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r)
  ctx.fill()
}
function stroke(ctx,points,colour,width){
  ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.beginPath()
  for(const p of points)ctx.lineTo(p.x,p.y)
  ctx.stroke()
}
const contains=(b,x,y)=>x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h
const overlaps=(a,b,gap=0)=>a.x+a.w+gap>b.x && b.x+b.w+gap>a.x && a.y+a.h+gap>b.y && b.y+b.h+gap>a.y
// Is the rectangle on either side of the segment, or beyond one of its ends?
function crosses({a,b,margin},r){
  if(Math.max(a.x,b.x)<r.x-margin || Math.min(a.x,b.x)>r.x+r.w+margin ||
     Math.max(a.y,b.y)<r.y-margin || Math.min(a.y,b.y)>r.y+r.h+margin)return false
  const dx=b.x-a.x,dy=b.y-a.y
  return Math.abs(dx*(r.y+r.h/2-a.y)-dy*(r.x+r.w/2-a.x))<=Math.abs(dx)*(r.h/2+margin)+Math.abs(dy)*(r.w/2+margin)
}

// Group the projected rail segments in short horizontal bands. Each
// label tests its own rows only, even when the whole network is visible.
function labelTracks(segments,h){
  const step=32,rows=Array.from({length:Math.ceil(h/step)},()=>[])
  const row=y=>clamp(Math.floor(y/step),0,rows.length-1)
  for(const e of segments){
    const from=row(Math.min(e.a.y,e.b.y)-e.margin),to=row(Math.max(e.a.y,e.b.y)+e.margin)
    for(let i=from;i<=to;i++)rows[i].push(e)
  }
  return rect=>{
    let result=0
    const to=row(rect.y+rect.h)
    for(let i=row(rect.y);i<=to;i++){
      for(const e of rows[i]){
        if(!crosses(e,rect))continue
        if(e.active)return 2
        result=1
      }
    }
    return result
  }
}

function scaleBar(ctx,z,h,width){
  const extent=width<345?36:68
  const unit=Math.pow(10,Math.floor(Math.log10(extent/z)))
  const km=[5,2,1].find(n=>n*unit*z<=extent)*unit
  const px=Math.round(km*z)
  const label=km<1?Math.round(km*1000)+' m':km+' km'
  ctx.font=font(10.5)
  const w=Math.ceil(ctx.measureText(label).width+px+23)
  box(ctx,9,h-31,w,22,6,'#0b141fd9')
  ctx.strokeStyle='#c2d6e5';ctx.lineWidth=1.5
  ctx.beginPath();ctx.moveTo(17,h-22.5);ctx.lineTo(17,h-18);ctx.lineTo(17+px,h-18);ctx.lineTo(17+px,h-22.5);ctx.stroke()
  ctx.fillStyle='#cee0ef';ctx.fillText(label,24+px,h-19.5)
  return {x:9,y:h-31,w,h:22}
}

function markerBounds(s){
  const r=s.r+2
  return {x:s.x-r,y:s.y-r,w:2*r,h:2*r}
}
function marker(ctx,s,selected){
  const {x,y,r}=s
  if(s.start || s.goal){
    const colour=s.start?yellow:'#fff'
    circle(ctx,x,y,r+5,s.start?'#ffcc323d':'#ffffff3d')
    circle(ctx,x,y,r+2,ink)
    circle(ctx,x,y,r,colour)
    circle(ctx,x,y,r-3,ink)
    if(s.start)circle(ctx,x,y,2,colour)
    return
  }
  circle(ctx,x,y,r+1.25,ink)
  circle(ctx,x,y,r,s.active?yellow:selected?'#9eb1c1':'#ecf5fb')
  if(s.r>=3.3)circle(ctx,x,y,r-1.6,s.active?ink:'#1a3043')
}

const offsets=[[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]]
function stopLabel(s,z){
  const pin=s.start||s.goal
  if(z<12 && !pin){
    if(s.central)return 'Karlsruhe'
    if(s.short.startsWith('Leopoldshafen '))return 'Leopoldshafen'
    if(s.short.startsWith('Germersheim '))return 'Germersheim'
  }
  if(s.detail&&(pin||z>=145))return s.short+' ('+s.detail+')'
  if(s.id==='py')return 'Marktplatz (Pyramide)'
  if(s.id==='ka' && (pin||z>=145))return 'Marktplatz (Kaiserstraße)'
  if(s.id==='k89')return 'Hbf Vorplatz'
  if(s.underground && (s.active||pin||z>=63))return s.short+' (U)'
  return s.short
}

function placeLabels(ctx,w,h,z,shown,segments,blocked,selected){
  const labels=[],names=new Set(),compact=w<460
  const [tabs,zoom,scale]=blocked
  const points=shown.map(markerBounds)
  const pins=shown.filter(s=>s.start||s.goal)
  const pinBoxes=pins.map(markerBounds)
  const trackAt=labelTracks(segments,h)
  const measure=name=>Math.ceil(ctx.measureText(name).width)
  function crop(name,width){
    if(measure(name)<=width)return name
    while(name.length>2 && measure(name+'…')>width)name=name.slice(0,-1)
    return name.trimEnd()+'…'
  }
  function draw(s,r){
    const {x,y,w:bw,h:bh,rows,type,padding,badge,line}=r
    const pin=s.start||s.goal,cy=y+bh/2
    const px=clamp(s.x,x,x+bw),py=clamp(s.y,y,y+bh)
    const length=Math.hypot(s.x-px,s.y-py)
    if(length>s.r+(pin?12:9)){
      const t=(s.r+1)/length
      stroke(ctx,[{x:s.x+(px-s.x)*t,y:s.y+(py-s.y)*t},{x:px,y:py}],pin?'#def1fcaa':'#b8cddd77',1)
    }
    blocked.push(r);labels.push({x,y,w:bw,h:bh,stop:s})
    if(pin){
      box(ctx,x-1.5,y-1.5,bw+3,bh+3,3,ink)
      box(ctx,x,y,bw,bh,2,s.start?yellow:'#f5fbff')
    }
    if(badge){
      box(ctx,x,cy-7.5,badge,15,2,linePaint(line).fill)
      ctx.font=font(10,800);ctx.fillStyle=linePaint(line).ink
      ctx.fillText(line,x+(badge-ctx.measureText(line).width)/2,cy+.6)
    }
    ctx.font=type
    ctx.fillStyle=pin?ink:s.active?'#fff6d8':selected?'#b6c6d3':'#eaf1f7'
    const tx=x+padding+(badge?badge+4:0)
    if(!pin){
      ctx.strokeStyle='#0c1724';ctx.lineWidth=3.8
      ctx.strokeText(rows[0],tx,cy+.6)
    }
    for(let i=0;i<rows.length;i++)ctx.fillText(rows[i],tx,cy+.6+(i-(rows.length-1)/2)*13)
  }

  // Find both endpoint captions together. On very narrow screens the two
  // free corners beside the controls can also hold a wrapped caption.
  function pinOptions(s){
    const options=[],type=font(compact?11.8:13,760),padding=compact?6:8
    const title=s.visit?'Station':s.start?'Start':'Ziel',name=stopLabel(s,z)
    const text=title+': '+name
    const [main,part]=name.split(/ (?=\((?!U\)))/)
    ctx.font=type
    function add(x,y,width,height,rows,extra=0){
      const r={x:Math.round(x),y:Math.round(y),w:width,h:height,type,rows,padding}
      if(blocked.some(b=>overlaps(r,b,4)) || pinBoxes.some(p=>overlaps(r,p,3)))return
      const dx=clamp(s.x,r.x,r.x+width)-s.x,dy=clamp(s.y,r.y,r.y+height)-s.y
      const rail=trackAt(r)
      r.cost=extra+Math.hypot(dx,dy)*.64+(rail===2?190:rail?12:0)
      points.forEach((b,j)=>{if(overlaps(r,b))r.cost+=shown[j].active?140:32})
      options.push(r)
    }
    const maxText=Math.max(58,w*.66)
    const rows=part&&measure(text)>maxText?[crop(title+': '+main,maxText),crop(part,maxText)]:[crop(text,maxText)]
    const bw=Math.max(...rows.map(measure))+padding*2,bh=rows.length>1?34:compact?22:24
    for(let i=0;i<24;i++){
      const [dx,dy]=offsets[i%8],gap=s.r+8+Math.floor(i/8)*17
      const y=clamp(s.y-bh/2+dy*(bh/2+gap),6,h-bh-6)
      const left=y<tabs.y+tabs.h+4?tabs.x+tabs.w+5:y+bh>scale.y-4?scale.x+scale.w+5:6
      const right=y<zoom.y+zoom.h+4?zoom.x-5:w-6
      if(right-left<bw)continue
      const x=clamp(s.x-bw/2+dx*(bw/2+gap),left,right-bw)
      add(x,y,bw,bh,rows,(i%8)*.9)
    }
    for(const top of [true,false]){
      const left=top?tabs.x+tabs.w+6:scale.x+scale.w+6
      const right=top?zoom.x-6:w-7,space=right-left-padding*2
      if(space<65)continue
      const wrap=top&&measure(text)>space
      const caption=part&&measure(text)>space?
        [crop(title+': '+main,space),crop(part,space)]:
        wrap?[title,crop(name,space)]:[crop(text,space)]
      const width=Math.max(...caption.map(measure))+padding*2
      const height=caption.length>1?34:compact?22:24
      const x=clamp(s.x-width/2,left,right-width)
      add(x,top?7:h-height-7,width,height,caption,caption[0]!==text?12:0)
    }
    return options.sort((a,b)=>a.cost-b.cost)
  }
  if(pins.length){
    const [first,second]=pins.map(pinOptions)
    let pair,cost=Infinity
    if(second)for(const a of first){
      const b=second.find(r=>!overlaps(r,a,5))
      if(b&&a.cost+b.cost<cost){pair=[a,b];cost=a.cost+b.cost}
    }
    if(!pair)pair=[first[0],second?.find(r=>!first[0]||!overlaps(r,first[0],5))]
    pins.forEach((s,i)=>{if(pair[i])draw(s,pair[i])})
  }

  let quota=Math.round(w*h/(compact?14500:17700))
  let inactive=selected?Math.floor(quota*.5):quota
  for(const [index,s] of shown.entries()){
    if(blocked.some(b=>overlaps(points[index],b)))continue
    const important=s.hub||s.terminal||s.active||s.rank>=40
    if(s.start||s.goal||quota<=0||(!s.active&&inactive<=0)||(!important&&z<24))continue
    const name=stopLabel(s,z)
    if(names.has(name))continue
    const type=font((compact?11.5:12.5)+(important?0:-.5),important?665:545)
    ctx.font=type
    const line=!selected&&s.terminal&&z>=14&&s.terminal.length<=3?s.terminal:null
    const badge=line?Math.max(16,7+line.length*6.4):0
    const label=crop(name,compact?147:184)
    const bw=measure(label)+2+(badge?badge+4:0),bh=16
    let best,score=Infinity
    for(let i=0;i<(important?16:8);i++){
      const [dx,dy]=offsets[i%8],gap=s.r+5+Math.floor(i/8)*14
      const x=Math.round(s.x-bw/2+dx*(bw/2+gap)),y=Math.round(s.y-bh/2+dy*(bh/2+gap))
      if(x<5||y<5||x+bw>w-5||y+bh>h-5)continue
      const r={x,y,w:bw,h:bh}
      if(blocked.some(b=>overlaps(r,b,5)))continue
      const rail=trackAt(r)
      if(rail===2||rail&&!s.active&&!s.terminal&&s.rank<65)continue
      let cost=i+(rail?17:0)
      if(points.some(b=>overlaps(r,b))){
        if(!s.active||points.some((b,i)=>shown[i].active&&overlaps(r,b)))continue
        cost+=42
      }
      if(cost<score){best=r;score=cost}
      if(cost<8)break
    }
    if(!best)continue
    quota--
    if(!s.active)inactive--
    names.add(name)
    draw(s,{...best,type,padding:1,rows:[label],badge,line})
  }
  return labels
}

function tip(ctx,s,w,h,[tabs,zoom]){
  circle(ctx,s.x,s.y,s.r+6,'#ffffff3d')
  circle(ctx,s.x,s.y,s.r+2,'#fff')
  circle(ctx,s.x,s.y,s.r,ink)
  circle(ctx,s.x,s.y,Math.max(1.7,s.r-2),yellow)
  const tiny=w<310||h<210
  const pad=tiny?8:11,lineHeight=tiny?13:15,rowHeight=tiny?18:22
  const title=font(tiny?11.5:12.5,720),badge=font(tiny?10:10.5,800)
  // Reserve the entire zoom column on short displays. Even a transfer
  // with eleven line badges fits below the two left-hand buttons.
  const right=tiny?zoom.x-6:w-8,available=right-8-pad*2
  ctx.font=title
  const measure=name=>Math.ceil(ctx.measureText(name).width)
  let names=[s.name]
  if(measure(s.name)>available){
    const words=s.name.replace('/','/ ').split(' ')
    let cost=Infinity
    for(let i=1;i<words.length;i++){
      const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ')
      const width=Math.max(measure(a),measure(b))
      if(width<cost){names=[a,b];cost=width}
    }
  }
  const nameWidth=Math.max(...names.map(measure))
  ctx.font=badge
  const rows=[[]]
  let length=0,longest=0
  for(const line of s.routes){
    const size=measure(line)+(tiny?9:12)
    if(length&&length+size>available){rows.push([]);length=0}
    rows[rows.length-1].push({line,size,offset:length})
    length+=size+4;longest=Math.max(longest,length-4)
  }
  const top=pad+names.length*lineHeight+2
  const tw=Math.min(available,Math.max(nameWidth,longest))+pad*2,th=top+rows.length*rowHeight+4
  let x=clamp(s.x-tw/2,8,right-tw)
  const above=s.y-th-17,below=s.y+17
  let y=above>=6&&!overlaps({x,y:above,w:tw,h:th},tabs,4)?above:Math.min(below,h-th-6)
  if(overlaps({x,y,w:tw,h:th},tabs,4))y=Math.min(h-th-6,tabs.y+tabs.h+5)
  if(overlaps({x,y,w:tw,h:th},zoom,4)){
    if(tw<zoom.x-14)x=zoom.x-tw-6
    else y=Math.min(h-th-6,zoom.y+zoom.h+5)
  }
  box(ctx,x-1,y-1,tw+2,th+2,10,'#698397')
  box(ctx,x,y,tw,th,9,'#06101b')
  ctx.font=title;ctx.fillStyle='white'
  names.forEach((name,i)=>ctx.fillText(name,x+pad,y+pad-2+(i+.5)*lineHeight,tw-2*pad))
  ctx.font=badge
  rows.forEach((row,i)=>{
    for(const {line,size,offset} of row){
      const px=x+pad+offset,py=y+top+i*rowHeight
      box(ctx,px,py,size,rowHeight-4,4,linePaint(line).fill);ctx.fillStyle=linePaint(line).ink
      ctx.fillText(line,px+(size-measure(line))/2,py+rowHeight/2-1.6)
    }
  })
}

/** Mount in a sized container. All selection and routing decisions stay with the caller. */
export function mountMap(element,data,{start,goal=null,path=[],onPick,station,profile,skip=[]}={}){
  const {stops,stations,paths}=network(data)
  const region=bounds([...stops,...paths.flatMap(p=>p.points)])
  const root=document.createElement('div')
  root.className='kvv-map'
  root.lang='de'
  root.innerHTML=`<style>${styles}</style>
    <canvas tabindex="0" role="application" aria-label="Liniennetz Karlsruhe. Pfeiltasten wählen einen Halt, Eingabe übernimmt ihn. Mit Plus und Minus zoomen, mit Pos1 zurück zur Übersicht."></canvas>
    <div class="km-group" role="group" aria-label="Kartenausschnitt"></div>
    <div class="km-group km-zoom" role="group" aria-label="Kartensteuerung"></div>
    <div class="km-status" role="status" aria-live="polite"></div>`
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d')
  const [tabs,zoom]=root.querySelectorAll('.km-group')
  const status=root.querySelector('.km-status')
  const button=(group,symbol,title,action,text='')=>{
    const b=document.createElement('button')
    b.type='button'
    b.title=title
    b.setAttribute('aria-label',title)
    b.innerHTML=icon(symbol)+text
    b.onclick=action
    group.appendChild(b)
    return b
  }
  const home=button(tabs,'city','Karlsruhe anzeigen',()=>setView('home'))
  const all=button(tabs,'all','Gesamtnetz anzeigen',()=>setView('all'),'Gesamtnetz')
  const section=button(tabs,'slope','Höhenprofil einblenden oder ausblenden',null,'Höhenprofil')
  section.className='km-section'
  section.hidden=true
  const street=button(tabs,'stairs','Treppen und Aufzüge zur Straße anzeigen',()=>{
    setView(view.access?'home':'access')
  },'Zugänge')
  street.className='km-access'
  street.hidden=true
  const compass=button(tabs,'north','Nach Norden ausrichten',()=>{
    north=!north
    setView(view.access?'access':'home')
  },'N')
  compass.className='km-north'
  compass.hidden=true
  const plus=button(zoom,'plus','Vergrößern (+)',()=>zoomBy(1.6))
  const minus=button(zoom,'minus','Verkleinern (−)',()=>zoomBy(1/1.6))
  const locate=button(zoom,'locate','Start zentrieren',()=>setView('start'))
  element.appendChild(root)

  const maximum=900
  const networkLabel=canvas.getAttribute('aria-label')
  let w=0,h=0,ratio=1,minimum=1,view={x:0,y:0,z:1},mode='home'
  let plan,display,north=false
  const detail=()=>plan&&view.angle!==undefined
  const minZoom=()=>detail()?Math.min(.4,stationView(plan,w,h,north,view.access).z*.55):minimum
  const maxZoom=()=>detail()?stationMax:maximum
  let route=[],legs=[],current,destination,hover,focus,shown=[],labels=[],skipped=''
  let frame=0,destroyed=false
  let probe
  const elevation=mountProfile(element,section,p=>{probe=p;schedule()})
  const pointers=new Map()
  function schedule(){
    if(!frame && !destroyed && w && h)frame=requestAnimationFrame(draw)
  }
  function draw(){
    frame=0
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    ctx.lineJoin='round';ctx.lineCap='round';ctx.textBaseline='middle'
    const controls=[tabs,zoom].map(el=>({x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}))
    if(detail()){
      display=paintStation(ctx,w,h,plan,view,controls,focus||hover,scaleBar)
      return
    }
    const {x,y,z}=view
    for(const s of stops){
      s.x=w/2+(s.u-x)*z
      s.y=h/2+(s.v-y)*z
    }
    background(ctx,w,h,view)
    const segments=tracks(ctx,paths,legs,view,w,h,ink,yellow)
    // Surface and underground stops can be nearly coincident on a long
    // through route. Separate just the two symbols after drawing the track.
    if(current && destination && current!==destination){
      const dx=destination.x-current.x,dy=destination.y-current.y
      const d=Math.hypot(dx,dy)
      if(d<22 && [current,destination].every(s=>s.x>=12 && s.y>=12 && s.x<=w-12 && s.y<=h-12)){
        const shift=(22-d)/2
        const sx=d?dx*shift/d:shift,sy=d?dy*shift/d:0
        current.x-=sx;current.y-=sy
        destination.x+=sx;destination.y+=sy
      }
    }
    shown=[]
    for(const s of stops){
      const pin=s.start||s.goal
      const major=s.terminal||s.hub||s.active
      s.r=pin?8:major?clamp(2+z*.035,2.1,5):clamp(1+z*.025,1.1,3.8)
      if(s.x<0||s.x>w||s.y<0||s.y>h)continue
      if(!pin && z<12 && s.central && s.id!=='ka')continue
      if(!pin && z<6 && !s.hub && !s.terminal && s.rank<31)continue
      const gap=z<8?7:z<20?4:1.9
      if(!pin && shown.some(p=>(p.x-s.x)**2+(p.y-s.y)**2<(s.r+p.r+gap)**2))continue
      shown.push(s)
    }
    const selected=route.length>1
    const scale=scaleBar(ctx,z,h,w)
    const blocked=[...controls,scale]
    // A caption or button must never share a hit area with a stop underneath
    // it. Keep labels and clickable dots on precisely the same visibility set.
    const clear=s=>{
      const r=markerBounds(s)
      return s.start||s.goal||!blocked.some(b=>overlaps(r,b))
    }
    shown=shown.filter(clear)
    labels=placeLabels(ctx,w,h,z,shown,segments,blocked,selected)
    shown=shown.filter(clear)
    for(let i=shown.length-1;i>=0;i--)marker(ctx,shown[i],selected)
    if(probe){
      const px=w/2+((probe.x-mapOrigin[0])/1000-x)*z,py=h/2+((probe.z-mapOrigin[1])/1000-y)*z
      ctx.lineWidth=2;ctx.strokeStyle='#ffcf36'
      circle(ctx,px,py,12,'#ffc93244');ctx.stroke()
      circle(ctx,px,py,6.6,ink);circle(ctx,px,py,4.2,yellow)
    }
    if(focus||hover)tip(ctx,focus||hover,w,h,controls)
  }
  function clearFocus(){
    hover=focus=null
    canvas.style.cursor=pointers.size?'grabbing':'grab'
    status.textContent=''
  }
  function fit(b,maxZ){
    // Leave room for both the controls and a label beside the northernmost stop.
    const left=w<345?21:31,right=w<310?56:67,top=w<460?60:56,bottom=h<230?54:45
    const z=Math.min(maxZ,Math.max(1,w-left-right)/Math.max(.001,b.right-b.left),
      Math.max(1,h-top-bottom)/Math.max(.001,b.bottom-b.top))
    return {x:(b.left+b.right+(right-left)/z)/2,y:(b.top+b.bottom+(bottom-top)/z)/2,z}
  }
  function changeView(next,kind='free'){
    view=next
    mode=kind
    if(detail()){
      const di=plan.underground?405:705
      view.x=clamp(view.x,-di,di);view.y=clamp(view.y,-di,di)
    }else if(kind==='free'){
      const padX=.27*w/view.z,padY=.27*h/view.z
      view.x=clamp(view.x,region.left-padX,region.right+padX)
      view.y=clamp(view.y,region.top-padY,region.bottom+padY)
    }
    compass.hidden=!detail()
    street.hidden=!detail()||!plan.access.length
    root.classList.toggle('km-tiny',w<310||h<210||!street.hidden&&w<380)
    root.classList.toggle('km-caption',w>=246)
    street.setAttribute('aria-pressed',String(!!view.access))
    street.title=view.access?'Zum Gleisplan zurück':'Treppen und Aufzüge zur Straße anzeigen'
    street.setAttribute('aria-label',street.title)
    if(detail()){
      compass.title=north?'An den Gleisen ausrichten':'Nach Norden ausrichten'
      compass.setAttribute('aria-label',compass.title)
      compass.setAttribute('aria-pressed',String(north))
      compass.querySelector('svg').style.transform='rotate('+(-view.angle)+'rad)'
      const platform=plan.selected?' Startgleis '+plan.selected+'.':''
      const keys=plan.refs.length>1?' Pfeiltasten wählen ein Gleis, Eingabe übernimmt es.':''
      const description=view.access?'Straßenzugänge '+current.name+'. Mit Pfeiltasten einen Zugang wählen und mit Eingabe vergrößern.':
        'Gleisplan '+current.name+'.'+platform+keys
      canvas.setAttribute('aria-label',description+
        ' Mit Plus und Minus zoomen, mit Pos1 zurück zur Station. Null zeigt das Gesamtnetz.')
    }else canvas.setAttribute('aria-label',networkLabel)
    home.setAttribute('aria-pressed',String(mode==='home'||!!detail()&&!view.access))
    all.setAttribute('aria-pressed',String(mode==='all'))
    plus.disabled=view.z>=maxZoom()
    minus.disabled=view.z<=minZoom()
    clearFocus()
    schedule()
  }
  function setView(kind){
    if(!w||!h){mode=kind;return}
    if(plan&&kind!=='all'){
      const next=stationView(plan,w,h,north,kind==='access'&&plan.access.length>0)
      if(kind==='start'){
        next.x=next.y=0
        next.z=Math.min(stationMax,Math.max(Math.min(w/73,h/42),detail()?view.z:next.z))
      }
      changeView(next,kind)
      return
    }
    const cityZ=Math.min(w/7.5,h/6.1)
    let next={x:0,y:.12,z:cityZ}
    if(kind==='all')next=fit(region,cityZ)
    else if(kind==='start' && current)next={x:current.u,y:current.v,z:Math.max(cityZ*2,view.z)}
    else if(route.length || destination){
      const points=[...legs.flatMap(p=>p.points),...route,current,destination].filter(Boolean)
      // Separate nearby surface and tunnel stops even on the smallest maps.
      const span=current && destination && current!==destination?
        Math.hypot(current.u-destination.u,current.v-destination.v):Infinity
      const maxZ=Math.min(maximum,Math.max(Math.min(w/1.45,h/.78),70/span))
      next=fit(bounds(points),maxZ)
    }
    changeView(next,kind)
  }
  function resize(){
    if(destroyed)return
    const width=root.clientWidth,height=root.clientHeight
    const dpr=Math.min(window.devicePixelRatio||1,3)
    if(!width||!height){
      cancelAnimationFrame(frame);frame=w=h=0
      return
    }
    if(width===w&&height===h&&ratio===dpr)return
    w=width;h=height;ratio=dpr
    root.classList.toggle('km-small',w<460)
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    minimum=fit(region,Math.min(w/7.5,h/6.1)).z
    if(mode==='free')changeView({...view,z:Math.max(minZoom(),view.z)})
    else setView(mode)
    // Resizing clears the canvas. Restore the image and hit regions before
    // the browser paints the newly opened dialog.
    cancelAnimationFrame(frame)
    draw()
    if(document.fonts?.status==='loading')document.fonts.ready.then(schedule)
  }
  function update(next={}){
    const a=next.start===undefined?start:next.start
    const b=next.goal===undefined?goal:next.goal
    const ids=next.path===undefined?path:next.path||[]
    elevation.update(next.station?undefined:next.profile)
    const bypass=(next.skip||[]).join('/')
    const sameRoute=ids.length===route.length && ids.every((id,i)=>route[i].id===id)&&skipped===bypass
    skipped=bypass
    if(!next.station&&!plan&&current!==undefined&&a===start&&b===goal&&sameRoute)return
    const previous=plan
    plan=next.station&&stationDiagram(a,next.station)
    display=null
    const keep=plan&&previous?.id===a&&mode==='free'&&detail()
    const refit=plan||previous||!sameRoute||b!==goal||mode==='home'||mode==='start'
    start=a;goal=b;path=ids
    current=stations.get(start)
    destination=stations.get(goal)
    for(const s of route)Object.assign(s,s.anchor)
    route=ids.map(id=>stations.get(id)).filter(Boolean)
    legs=selection(data,route,stations)
    const active=new Set(route)
    for(const id of next.skip||[])active.delete(stations.get(id))
    for(const s of stops){
      s.start=s===current
      s.visit=s.start&&route.length===1&&!destination
      s.goal=s===destination
      s.active=active.has(s)
      s.priority=s.start?500:s.goal?490:s.rank+(s.active?200:0)
    }
    stops.sort((p,q)=>q.priority-p.priority || p.id.localeCompare(q.id))
    const trip=route.length || destination
    home.innerHTML=current?.visit?icon(plan?'rails':'locate')+'Station':trip?icon('path')+'Route':icon('city')+'Karlsruhe'
    home.title=current?.visit?'Station anzeigen':trip?'Route anzeigen':'Karlsruhe anzeigen'
    locate.title=plan?'Zug zentrieren':current?.visit?'Station zentrieren':'Start zentrieren'
    locate.setAttribute('aria-label',locate.title)
    home.setAttribute('aria-label',home.title)
    locate.hidden=!current
    if(keep)changeView(transferView(previous,plan,view))
    else if(refit)setView(view.access&&plan?.access.length?'access':mode==='start'&&sameRoute?'start':'home')
    else schedule()
    return plan?.dimensions
  }

  function zoomBy(factor,from={x:w/2,y:h/2},to=from){
    const z=clamp(view.z*factor,minZoom(),maxZoom())
    if(z===view.z && from.x===to.x && from.y===to.y)return
    // Keep the point under the cursor or the midpoint of two fingers fixed.
    changeView({...view,x:view.x+(from.x-w/2)/view.z-(to.x-w/2)/z,
      y:view.y+(from.y-h/2)/view.z-(to.y-h/2)/z,z})
  }
  function point(e){
    const rect=canvas.getBoundingClientRect()
    return {x:(e.clientX-rect.left)*w/rect.width,y:(e.clientY-rect.top)*h/rect.height}
  }
  function hit({x,y},touch){
    if(detail())return hitStation(display,{x,y},touch)
    const label=labels.find(r=>contains(r,x,y))
    if(label)return label.stop
    let nearest,dist=touch?20:11
    for(const s of shown){
      const d=Math.hypot(s.x-x,s.y-y)
      if(d<dist){nearest=s;dist=d}
    }
    return nearest
  }
  function choose(item){
    if(detail()){
      if(view.access&&item?.osm){
        changeView(focusAccess(plan,view,item,w,h))
        focus=item
        status.textContent=item.description+': '+item.title
      }else if(item?.ref&&item.ref!==plan.selected&&plan.refs.includes(item.ref))plan.onTrack?.(item.ref)
    }else if(item)onPick?.(item.id)
  }
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?h:1)
    zoomBy(Math.exp(clamp(-dy*(e.ctrlKey ? .012 : .0025),-.7,.7)),point(e))
  },{passive:false})
  let origin,pressedAccess,dragging=false
  canvas.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    origin=point(e)
    pressedAccess=view.access&&hit(origin,e.pointerType==='touch')
    pointers.set(e.pointerId,origin)
    dragging=pointers.size>1
    clearFocus();schedule()
  }
  const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  canvas.onpointermove=e=>{
    const p=point(e)
    const prev=pointers.get(e.pointerId)
    if(prev){
      if(!dragging && distance(p,origin)<(e.pointerType==='touch'?7:4))return
      dragging=true
      pointers.set(e.pointerId,p)
      if(pointers.size===2){
        const other=Array.from(pointers.values()).find(q=>q!==p)
        const factor=Math.max(2,distance(p,other))/Math.max(2,distance(prev,other))
        zoomBy(factor,midpoint(prev,other),midpoint(p,other))
      }else zoomBy(1,prev,p)
    }else if(!pointers.size && e.pointerType!=='touch'){
      const s=hit(p,false)
      if((s===hover||detail()&&!view.access&&s?.ref===hover?.ref)&&!focus)return
      clearFocus()
      hover=s
      if(hover)canvas.style.cursor='pointer'
      schedule()
    }
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return
    if(!pointers.size){
      canvas.style.cursor='grab'
      const touch=e.pointerType==='touch',p=point(e)
      if(e.type==='pointerup' && !dragging && distance(p,origin)<(touch?7:4)){
        choose(pressedAccess||hit(p,touch))
      }
    }
  }
  canvas.onpointerleave=()=>{
    if(!pointers.size && hover){clearFocus();schedule()}
  }
  canvas.onblur=()=>{clearFocus();schedule()}
  canvas.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const direction={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if(direction&&detail()&&view.access){
      const step=direction[0]+direction[1],list=plan.access
      const index=focus?list.indexOf(focus):step>0?-1:0
      const next=list[(index+step+list.length)%list.length]
      if(!display?.markers?.some(m=>m.item===next))setView('access')
      focus=next;hover=null
      status.textContent=next.description+': '+next.title
      schedule()
    }else if(direction&&detail()){
      const refs=plan.refs
      if(refs.length){
        const index=Math.max(0,refs.indexOf(focus?.ref||plan.selected))
        const ref=refs[(index+direction[0]+direction[1]+refs.length)%refs.length]
        if(!display?.labels.some(b=>b.item.ref===ref))setView('home')
        focus={ref};hover=null
        status.textContent='Gleis '+ref+(ref===plan.selected?' ausgewählt':'')
        schedule()
      }
    }else if(direction){
      const [dx,dy]=direction
      const from=focus||current
      let next,distance=Infinity
      for(const s of stops){
        const x=s.u-(from?.u??view.x),y=s.v-(from?.v??view.y)
        const forward=x*dx+y*dy
        if(forward<=0)continue
        const cost=forward+Math.abs(x*dy-y*dx)*2
        if(cost<distance){next=s;distance=cost}
      }
      if(next){
        if(next.x<30||next.x>w-58||next.y<60||next.y>h-36)
          changeView({x:next.u,y:next.v,z:view.z})
        focus=next;hover=null
        status.textContent=next.name+', Linien '+next.routes.join(', ')
        schedule()
      }
    }else if(e.key==='+'||e.key==='=')zoomBy(1.6)
    else if(e.key==='-')zoomBy(1/1.6)
    else if(e.key==='Home')setView('home')
    else if(e.key==='0')setView('all')
    else if(e.key==='Enter'||e.key===' '){
      if(!e.repeat)choose(focus||hover||current)
    }else return
    e.preventDefault()
    e.stopPropagation()
  }
  update({start,goal,path,station,profile,skip})
  const observer=new ResizeObserver(resize)
  observer.observe(root)
  if(typeof __WEB__!=='undefined'&&__WEB__)window.addEventListener('rail-district',schedule)
  resize()
  return {update,destroy(){
    destroyed=true
    if(typeof __WEB__!=='undefined'&&__WEB__)window.removeEventListener('rail-district',schedule)
    cancelAnimationFrame(frame)
    observer.disconnect()
    elevation.destroy()
    pointers.clear()
    root.remove()
  }}
}

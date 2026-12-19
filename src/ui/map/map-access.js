import {entrances,liftHouses} from '../../stations/tunnel/station-tunnel-entrance-data.js'

// Orientation points on the street from KVV station area plans, Dec 2025.
// The individual stairs often end in a mezzanine. Do not infer direct
// connections to a particular platform from proximity on the map.
// https://www.kvv.de/liniennetz/haltestellen.html
const landmarks={
  219640989:'Bernhardusplatz',219640990:'KIT-Campus Süd',497735897:'Durlacher Allee',620700135:'Brunnenstraße',
  620700140:'Durlacher Allee',638704474:'Bernhardusplatz',863412072:'KIT-Campus Süd',1122435512:'Brunnenstraße',
  258902963:'Waldhornstraße',611797236:'Berliner Platz',1011471129:'Kronenplatz',1011471130:'Kronenplatz',
  1011501134:'Englerstraße',274291115:'Waldhornstraße',1011471131:'Berliner Platz',
  353062897:'Lammstraße Nord',620692204:'Schloss',1011457789:'Ritterstraße',1011457790:'Ritterstraße',
  1025923778:'Lammstraße Süd',758151844:'Kaiserstraße Süd',772870493:'Kaiserstraße Nord',
  371970582:'Karlstraße Nord',507835954:'Karlstraße Süd',1012825275:'Douglasstraße Süd',1012825281:'Douglasstraße Nord',
  313382604:'Kaiserstraße Nord',1012825280:'Europaplatz',
  610022539:'Stadtkirche',610022556:'Rathaus',610022558:'Schloss',610022555:'Marktplatz',
  617823019:'Staatstheater',620125884:'Karl-Friedrich-Straße',620125885:'Ettlinger Tor',625803381:'Kriegsstraße',
  10196962141:'Karl-Friedrich-Straße',1132200833:'Staatstheater',1132200842:'Ettlinger Straße',
  625808954:'Schützenstraße',625808955:'Schützenstraße',625808972:'Nowackanlage',625808974:'Nowackanlage',
  822840153:'Ettlinger Straße',822864700:'Festplatz'
}

export function stationAccess(id){
  const points=[]
  function add(osm,x,z,yaw,kind,description,front,rear,start,end){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const pt=(u,v)=>[x+c*u+s*v,z-s*u+c*v]
    const name=landmarks[osm]
    // At Kongresszentrum the same street has the same facility on either
    // side. Include the side when focusing one of the twin entrances.
    const title=id==='ko'&&kind!==2?name+([625808954,625808974].includes(osm)?' West':' Ost'):name
    points.push({osm,kind,description,name,title,anchor:[x,z],
      ring:[pt(-front/2,start),pt(-rear/2,end),pt(rear/2,end),pt(front/2,start)]})
  }
  for(const [key,osm,x,z,a,b,w,lanes,tail=w] of entrances){
    if(key!==id)continue
    const run=Math.hypot(a-x,b-z)
    // Same 45 cm clearance at Europaplatz as the street mesh.
    const yaw=Math.atan2(a-x,b-z)+(osm===1012825281?Math.atan2(.45,run):0)
    const description=lanes==='s'?'Treppe':lanes.includes('s')?'Treppe und Rolltreppe':'Rolltreppe'
    add(osm,x,z,yaw,lanes==='s'?0:1,description,w,tail,0,run)
  }
  for(const [key,osm,x,z,a,w,d] of liftHouses){
    if(key===id)add(osm,x,z,Math.PI*(90-a)/180,2,'Aufzug',w,w,-d/2,d/2)
  }
  return points
}

const colours=['#7fe4cf','#8bbdff','#ffbfda']
const names=['Treppe','Rolltreppe','Aufzug']
const glyphs=[
  'M-6 4H-3V1H0V-2H3V-5H6',
  'M-6 4H-3L4-3H6M-6 0H-4L2-6H6M-4-4V-3',
  'M-3 5V-5M-5.5-2.5L-3-5-.5-2.5M3-5V5M.5 2.5L3 5 5.5 2.5'
]
const icons=[]
const dark='#0a1722'
const has=(b,x,y)=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h
function glyph(ctx,x,y,r,kind){
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(r/10,r/10)
  ctx.fillStyle=colours[kind];ctx.strokeStyle=dark;ctx.lineWidth=1.8
  ctx.beginPath();ctx.roundRect(-10,-10,20,20,5);ctx.fill();ctx.stroke()
  icons[kind]??=new Path2D(glyphs[kind])
  ctx.stroke(icons[kind])
  ctx.restore()
}
function legend(ctx,w,h,scale){
  ctx.font='600 10.5px Inter, system-ui, sans-serif'
  const lengths=names.map(t=>Math.ceil(ctx.measureText(t).width+29))
  const size=lengths.reduce((sum,n)=>sum+n,4)
  if(size+scale.x+scale.w+15>w)return
  let x=w-size-9
  const y=h-20
  ctx.fillStyle=dark
  ctx.beginPath();ctx.roundRect(x,y-11,size,22,6);ctx.fill()
  for(let i=0;i<names.length;i++){
    glyph(ctx,x+13,y,8,i)
    ctx.fillStyle='#e2ebef';ctx.fillText(names[i],x+23,y+.5)
    x+=lengths[i]
  }
  return {x:w-size-9,y:y-11,w:size,h:22}
}

// The symbol sits over the street mouth. On small screens displace the
// badge only as far as needed, and keep a leader at its surveyed point.
export function drawAccess(ctx,w,h,plan,screen,controls,focus,scale){
  const small=w<430||h<215,r=small?8:11
  const key=legend(ctx,w,h,scale),boxes=[...controls,scale,key].filter(Boolean)
  // Keep the focused entrance readable even if only the symbols fit
  // around the platform. This space is free when there is no colour key.
  const left=scale.x+scale.w+5
  const caption=focus&&!key?{x:left,y:h-37,w:w-left-7,h:33,item:focus}:null
  if(caption)boxes.push(caption)
  const space=({x,y,w:a,h:b})=>x>=3&&y>=3&&x+a<=w-3&&y+b<=h-3&&
    !boxes.some(p=>x+a+2>p.x&&p.x+p.w+2>x&&y+b+2>p.y&&p.y+p.h+2>y)
  const markers=[],labels=[]
  for(const item of plan.access){
    const [a,b,c,d]=item.ring.map(screen)
    const [x,y]=screen(item.anchor)
    const colour=colours[item.kind]
    ctx.fillStyle=colour+'55';ctx.strokeStyle=colour;ctx.lineWidth=1.2
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.lineTo(...d)
    ctx.closePath();ctx.fill();ctx.stroke()
    if(item.kind!==2){
      ctx.lineWidth=.9;ctx.beginPath()
      const count=Math.floor(Math.hypot(b[0]-a[0],b[1]-a[1])/4)
      for(let j=1;j<count;j++){
        const t=j/count
        ctx.moveTo(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)
        ctx.lineTo(d[0]+(c[0]-d[0])*t,d[1]+(c[1]-d[1])*t)
      }
      ctx.stroke()
    }
    if(x<-r||y<-r||x>w+r||y>h+r)continue
    let box
    for(let distance=0;distance<=r*5&&!box;distance+=r*.68){
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        const b={x:Math.round(x+Math.cos(a)*distance-r),y:Math.round(y+Math.sin(a)*distance-r),w:2*r,h:2*r}
        if(space(b)){box=b;break}
      }
    }
    if(!box)continue
    boxes.push(box)
    markers.push({...box,x0:x,y0:y,item})
  }
  for(const m of markers){
    const x=m.x+r,y=m.y+r
    if(Math.hypot(x-m.x0,y-m.y0)>r){
      ctx.strokeStyle=colours[m.item.kind];ctx.lineWidth=1.3
      ctx.beginPath();ctx.moveTo(m.x0,m.y0);ctx.lineTo(x,y);ctx.stroke()
      ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(m.x0,m.y0,2.4,0,Math.PI*2);ctx.fill()
    }
    if(m.item===focus){
      ctx.strokeStyle='#ffdc68';ctx.lineWidth=2
      ctx.beginPath();ctx.roundRect(m.x-2,m.y-2,2*r+4,2*r+4,6);ctx.stroke()
    }
    glyph(ctx,x,y,r,m.item.kind)
  }
  const seen=new Set()
  for(const p of plan.train.map(screen))boxes.push({x:p[0]-3,y:p[1]-3,w:6,h:6})
  const sorted=markers.slice().sort((a,b)=>Number(b.item===focus)-Number(a.item===focus))
  ctx.font='630 '+(small?10:11.5)+'px Inter, system-ui, sans-serif'
  function label(b,item,selected){
    labels.push({...b,item})
    seen.add(item.name)
    ctx.fillStyle=dark+'f4'
    ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,5);ctx.fill()
    ctx.fillStyle=selected?'#ffdc68':'#e0edf5'
    ctx.fillText(selected?item.title:item.name,b.x+6,b.y+9,b.w-12)
    if(selected){
      ctx.fillStyle=colours[item.kind]
      ctx.fillText(item.description,b.x+6,b.y+23,b.w-12)
    }
  }
  if(caption)label(caption,focus,true)
  for(const m of sorted){
    const {item}=m,selected=item===focus
    if(seen.has(item.name)||!selected&&item.kind===2)continue
    const rows=selected?[item.title,item.description]:[item.name]
    const width=Math.ceil(Math.max(...rows.map(t=>ctx.measureText(t).width)))+12,height=selected?33:18
    const x=m.x+r,y=m.y+r
    const dx=x<=w*.5?1:-1,dy=y<h*.5?-1:1
    const shifts=[[dx,0],[0,dy],[-dx,0],[0,-dy],[dx,dy],[-dx,dy],[dx,-dy],[-dx,-dy]]
    for(const [i,j] of shifts){
      const b={x:Math.round(x-width/2+i*(r+4+width/2)),y:Math.round(y-height/2+j*(r+4+height/2)),w:width,h:height}
      if(!space(b))continue
      label(b,item,selected)
      boxes.push(b)
      break
    }
  }
  return {scale,key,markers,labels,hits:[],platforms:[]}
}

export function hitAccess(display,x,y,touch){
  for(const b of [...display.markers,...display.labels])if(has(b,x,y))return b.item
  let best,distance=touch?18:8
  for(const m of display.markers){
    const d=Math.hypot(x-m.x0,y-m.y0)
    if(d<distance){distance=d;best=m.item}
  }
  return best
}

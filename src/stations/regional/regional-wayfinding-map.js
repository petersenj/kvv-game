import berths from '../../data/berths.json' with {type:'json'}

// The printed interchange diagram shares the regional station's projected
// geometry. Stretch the transverse axis slightly for the narrow platforms.
// One sheet per station, with a separate locator at each individual case.
const navy='#113972',ochre='#ffca31',paper='#f7f9fa'
const w=928,h=664
function view(station){
  const length=p=>{
    const along=p.outline.map(([x,z])=>x*Math.sin(p.yaw)+z*Math.cos(p.yaw))
    return Math.max(...along)-Math.min(...along)
  }
  const longest=station.platforms.reduce((p,q)=>length(p)>length(q)?p:q)
  const c=Math.cos(longest.yaw),s=Math.sin(longest.yaw)
  const axes=([x,z])=>[x*s+z*c,x*c-z*s]
  const points=station.platforms.flatMap(p=>p.outline.map(axes))
  const xs=points.map(q=>q[0]),ys=points.map(q=>q[1])
  const a=Math.min(...xs),b=Math.max(...xs),d=Math.min(...ys),e=Math.max(...ys)
  const k=(w-108)/(b-a),m=Math.min(k*5.2,(h-216)/(e-d+3.6))
  return p=>{
    const [u,v]=axes(p)
    return [w*.5+(u-(a+b)*.5)*k,h*.5-6+(v-(d+e)*.5)*m]
  }
}

function edge(p,x,z,side){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const dx=c*side,dz=-s*side
  const lines=p.outline
  let hit=Infinity
  for(let i=0,j=lines.length-1;i<lines.length;j=i++){
    const [a,b]=lines[j],[u,v]=lines[i]
    const before=(a-x)*s+(b-z)*c,after=(u-x)*s+(v-z)*c
    if((before>0)===(after>0))continue
    const t=before/(before-after)
    const gap=(a+(u-a)*t-x)*dx+(b+(v-b)*t-z)*dz
    if(gap>0)hit=Math.min(gap,hit)
  }
  if(hit<Infinity)return [x+dx*(hit+1.56),z+dz*(hit+1.56)]
}

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function labels(station,project,avoid){
  // Select among the measured sign positions on this side of the island.
  // A single platform can carry several track sections, e.g. 2a and 2b.
  const choices=new Map()
  for(const p of station.platforms)for(const [kind,x,z,o]of p.fixtures){
    if(kind!=='track')continue
    for(const side of [-1,1]){
      const ref=side<0?o.left:o.right
      if(!ref)continue
      const q=edge(p,x,z,side)
      if(!q)continue
      if(!choices.has(ref))choices.set(ref,[])
      choices.get(ref).push(project(q))
    }
  }
  const picked=[]
  for(const [ref,points]of [...choices].sort((a,b)=>a[1].length-b[1].length)){
    let best,score=-Infinity
    for(const p of points){
      const margin=Math.min(...avoid.map(q=>distance(q,p)),...picked.map(q=>distance(q.point,p)))
      const value=Math.min(margin,68)-Math.abs(w*.5-p[0])*.055
      if(value>score){best=p;score=value}
    }
    picked.push({ref,point:best})
  }
  return picked
}

export const locator={key:'case-location',w:64,h:64,draw(g,w,h){
  g.fillStyle=paper;g.fillRect(0,0,w,h)
  g.fillStyle='#be2028';g.beginPath();g.arc(w*.5,h*.5,w*.42,0,Math.PI*2);g.fill()
  g.fillStyle=paper;g.beginPath();g.arc(w*.5,h*.5,w*.17,0,Math.PI*2);g.fill()
}}

export function wayfindingMap(station,id,title){
  const project=view(station)
  const positions=[],stairs=[],lifts=[]
  for(const p of station.platforms){
    for(const [kind,x,z]of p.fixtures)if(kind==='timetable')positions.push(project([x,z]))
    for(const [x,z,u,v]of p.stairs||[])stairs.push(project([(x+u)*.5,(z+v)*.5]))
    for(const [x,z]of p.lifts||[])lifts.push(project([x,z]))
  }
  const tracks=labels(station,project,[...positions,...stairs,...lifts])
  const art={key:'plan/'+id,w,h,draw(g,w,h){
    const text=(label,x,y,size,align='left',limit=w,colour=navy)=>{
      g.fillStyle=colour;g.font='650 '+size+'px Inter, sans-serif'
      g.textBaseline='middle';g.textAlign=align;g.fillText(label,x,y,limit)
    }
    const box=(x,y,width,height,colour)=>{
      g.fillStyle=colour;g.fillRect(x-width/2,y-height/2,width,height)
    }
    const path=(points,fill,stroke,width)=>{
      g.beginPath()
      for(const [x,y]of points)g.lineTo(x,y)
      if(fill){g.closePath();g.fillStyle=fill;g.fill()}
      g.lineWidth=width;g.strokeStyle=stroke;g.stroke()
    }
    const stair=(x,y)=>{
      box(x,y,24,24,ochre)
      path([[-9,6],[-4,6],[-4,1],[1,1],[1,-4],[7,-4],[7,-8]].map(([u,v])=>[x+u,y+v]),null,'#18273f',2.8)
    }
    const lift=(x,y)=>{
      box(x,y,26,24,navy)
      text('↕',x,y+1,19,'center',20,paper)
    }
    box(w/2,h/2,w,h,paper)
    g.save()
    g.beginPath();g.rect(18,76,w-36,h-161);g.clip()
    const [ox,oz]=station.origin
    for(const [,line]of berths[id]||[]){
      const points=line.map(([x,z])=>project([x-ox,z-oz]))
      path(points,null,'#979fa9',3.3);path(points,null,'#e1e6e9',1.3)
    }
    for(const p of station.platforms)path(p.outline.map(project),'#ccd8df','#8297a9',1.8)
    for(const [x,y]of stairs)stair(x,y)
    for(const [x,y]of lifts)lift(x,y)
    for(const {point:[x,y],ref}of tracks){
      const width=ref.length>1?45:32
      box(x,y,width+5,35,paper);box(x,y,width,30,navy)
      text(ref,x,y+1,23,'center',width-6,paper)
    }
    g.restore()
    box(w/2,36,w,72,navy)
    text('Bahnsteigplan',24,39,35,'left',274,paper)
    text(title,w-27,39,34,'right',w-355,paper)
    box(w*.5,h-84,w-42,2,'#9bafbf')
    let x=43
    box(x,h-50,25,25,paper)
    g.save();g.translate(x-13,h-63);locator.draw(g,26,26);g.restore()
    text('Standort',x+23,h-48,20);x+=146
    if(stairs.length){stair(x,h-50);text('Treppe',x+22,h-48,20);x+=122}
    if(lifts.length){lift(x,h-50);text('Aufzug',x+22,h-48,20)}
    text('Schematisch · © OpenStreetMap-Mitwirkende',w-26,h-47,17,'right',424,'#495f77')
  }}
  return {art,tracks,position(x,z){
    const [u,v]=project([x,z])
    return [(u-3)/(w-6)-.5,.5-(v-3)/(h-6)]
  }}
}

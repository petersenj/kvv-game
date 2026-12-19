import { Batch, S } from '../../rendering/geometry.js'
import { timetableTime } from '../../simulation/timetable.js'

// North gable, seen from the tram platforms. All relief is in front of z.
// Reference: commons.wikimedia.org/wiki/File:Karlsruhe_asv2022-10_img17_Hauptbahnhof.jpg
const stone=0xecd8b9, cut=0xb69d80, recess=0x806c57
const tau=Math.PI*2, frameRadius=.64
const square=(x,y,r,z)=>[[x-r,y-r,z],[x+r,y-r,z],[x+r,y+r,z],[x-r,y+r,z]]
const circle=(x,y,r,z,n=60)=>Array.from({length:n},(_,i)=>
  [x+r*Math.cos(i*tau/n),y+r*Math.sin(i*tau/n),z])

// The square coffers have two rebates and a recessed four-petal stamp.
function coffer(b,x,y,z,w,h){
  const frame=(k,d)=>[
    [x-k*w,y-k*h,z+d*w],[x+k*w,y-k*h,z+d*w],
    [x+k*w,y+k*h,z+d*w],[x-k*w,y+k*h,z+d*w]
  ]
  const rings=[frame(.5,.014),frame(.41,.014),frame(.395,.007),frame(.30,.007),frame(.285,0)]
  b.loft([frame(.5,-.008),rings[0]],cut)
  for(let i=0;i<4;i++)b.loft([rings[i],rings[i+1]],i%2?cut:stone)
  b.fan(rings[4],0xe2ceaf)
  const r=Math.min(w,h)*.132
  b.fan(square(x,y,r,z+.004*w),recess)
  for(const a of [-1,1])for(const c of [-1,1]){
    const leaf=(u,v)=>[x+a*r*u,y+c*r*v,z+.010*w]
    b.fan([leaf(.87,.87),leaf(.10,.87),leaf(.38,.38),leaf(.87,.10)],stone)
  }
  b.fan([[x-r*.77,y,z+.01*w],[x,y+r*.77,z+.01*w],[x+r*.77,y,z+.01*w],[x,y-r*.77,z+.01*w]],stone)
  b.fan(square(x,y,r*.16,z+.014*w),recess)
}

// Three courses of paired hanging garlands between consecutive coffers.
function garlands(b,x,y,z,w,h){
  for(let row=0;row<3;row++)for(const side of [-1,1]){
    const point=(u,v,d)=>[x+side*w*u,y+(row+v)*h/3,z+d*w]
    const bow=t=>.65-1.6*t*(1-t)
    for(let i=0;i<4;i++){
      const a=i/4,c=(i+1)/4,l=.068+.364*a,r=.068+.364*c
      const p=point(l,bow(a),.011),q=point(r,bow(c),.011)
      b.quad(point(l,bow(a)-.24,0),point(r,bow(c)-.24,0),q,p,cut)
      b.quad(p,q,point(r,bow(c)+.33,.003),point(l,bow(a)+.33,.003),stone)
    }
    for(const u of [.057,.443]){
      b.fan([point(u-.047,.56,.014),point(u-.022,.15,0),point(u+.022,.15,0),
        point(u+.047,.56,.014),point(u+.022,.96,.019),point(u-.022,.96,.019)],stone)
    }
  }
}

// Five continuous carved bands. The centre has three panels below the
// clock and one above. The other bands step down under the two roof slopes.
export function addHbfReliefs(b,z,pitch,width,sill,peak,diameter){
  const top=x=>peak-.15-.51*Math.abs(x)
  const plane=z+.012*width
  const below=sill+(3.10-frameRadius)*diameter,above=sill+(3.10+frameRadius)*diameter
  for(let i=-2;i<=2;i++){
    const x=i*pitch
    const behindClock=(y,h)=>i===0&&y>=below&&y+h<=above
    for(const side of [-1,1]){
      const edge=x+side*width*.5
      b.quad([x,sill,plane],[edge,sill,plane],[edge,top(edge),plane],[x,top(x),plane],0xc9b495)
      b.quad([edge,sill,z],[edge,sill,plane],[edge,top(edge),plane],[edge,top(edge),z],cut)
      b.quad([x,sill,z],[x,sill,plane],[edge,sill,plane],[edge,sill,z],recess)
      // Fine horizontal fluting on the outside and a line of folded leaves
      // against the coffer edges. Their ends follow the pitch of the roof.
      const point=(u,y,d)=>[x+side*u*width,y,plane+d*width]
      const start=top(x+side*width*.35),end=top(x+side*width*.49),step=width*.038
      const flute=(y,d)=>{
        const u=.35+.14*Math.max(0,Math.min(1,(y-start)/(end-start)))
        return [point(end>start ? u : .35,y,d),point(end>start ? .49 : u,y,d)]
      }
      for(let y=sill;y+step<Math.max(start,end);y+=step){
        if(behindClock(y,step))continue
        const [l,r]=flute(y+.64*step,.0035),[a,c]=flute(y+step,0)
        b.quad(...flute(y,0),r,l,0xdec9ac)
        b.quad(l,r,c,a,0xe5cfb2)
      }
      const innerTop=Math.min(top(x+side*width*.35),top(x+side*width*.26))
      for(let y=sill;y+2*step<=innerTop;y+=2*step){
        if(behindClock(y,2*step))continue
        const base=point(.30,y,0),tip=point(.30,y+2*step,0)
        const ridge=point(.30,y+step,.015)
        for(const half of [-1,1]){
          b.fan([point(.30+.037*half,y+step,.007),tip,ridge,base],half===1?stone:0xd9c2a4)
        }
      }
    }
    const cap=Math.min(top(x-width*.255),top(x+width*.255))
    function panels(bottom,ceiling,count){
      const step=Math.min(.76*diameter,(ceiling-bottom)/(count+.24))
      const h=step*.24,w=width*.51
      for(let j=0;j<=count;j++){
        const y=bottom+j*step
        garlands(b,x,y,plane,w,h)
        if(j<count)coffer(b,x,y+(h+step)*.5,plane+.004*width,w,step-h)
      }
    }
    if(i===0){
      panels(sill,below,3)
      panels(above,cap,1)
    }else panels(sill,cap,6-Math.abs(i))
  }
}

function surround(b,x,y,z,d){
  // Stepped square spandrels, a ring of stone beads, then the dark reveal.
  const frame=(r,v)=>square(x,y,r*d,z+v*d)
  b.loft([frame(frameRadius,0),frame(frameRadius,.047)],cut)
  b.fan(frame(frameRadius,.039),0xddc9ab)
  for(let i=0;i<5;i++){
    const r=frameRadius-.032*i
    b.loft([frame(r,.047),frame(r-.022,.047)],stone)
    b.loft([frame(r-.022,.047),frame(r-.032,.041)],cut)
    b.loft([frame(r-.032,.041),frame(r-.032,.047)],recess)
  }
  const ring=(r,v)=>circle(x,y,r*d,z+v*d)
  b.loft([ring(.624,.046),ring(.605,.067)],cut)
  b.loft([ring(.605,.067),ring(.521,.067)],stone)
  b.loft([ring(.521,.067),ring(.503,.071)],0xffebc8)
  b.loft([ring(.503,.071),ring(.499,.042)],0x473e35)
  for(let i=0;i<60;i++){
    const a=i*tau/60,u=x+d*.567*Math.cos(a),v=y+d*.567*Math.sin(a)
    const crown=circle(u,v,.015*d,z+.072*d,6)
    b.loft([circle(u,v,.024*d,z+.067*d,6),crown],recess)
    b.fan(crown,0xf1dbb9)
  }
}

function clockFace(b,x,y,z,d,minutes,night){
  // Opal dial. The backlight at night is noticeably warmer than daylight.
  const rim=circle(x,y,.5*d,z+.053*d)
  const first=b.p.length/3
  b.vertex([x,y,z+.053*d],night?0xffe099:0xe6edf2,S.light)
  for(let i=0;i<rim.length;i++){
    b.vertex(rim[i],night?0xfff3be:0xb5c2d1,S.light)
    b.idx.push(first,first+i+1,first+(i+1)%rim.length+1)
  }
  const ink=0x1e2530
  function local(angle){
    const c=Math.cos(angle)*d,s=Math.sin(angle)*d
    return (u,v,depth)=>[x+c*u+s*v,y+c*v-s*u,z+depth*d]
  }
  for(let i=0;i<12;i++){
    const p=local(i*tau/12),w=i%3 ? .023 : .030
    const inner=i%3 ? .311 : .295
    b.quad(p(-w,inner,.060),p(w,inner,.060),p(w,.431,.060),p(-w,.431,.060),ink,S.dark)
  }
  for(const [period,length,w,depth] of [[720,.266,.033,.066],[60,.394,.021,.079]]){
    const p=local(tau*minutes/period)
    const hand=v=>[p(-w,-.076,v),p(w,-.076,v),p(w,length-.022,v),
      p(.45*w,length,v),p(-.45*w,length,v),p(-w,length-.022,v)]
    const front=hand(depth)
    b.loft([hand(depth-.009),front],0x11151c,S.dark)
    b.fan(front,ink,S.dark)
  }
  b.fan(circle(x,y,d*.029,z+.082*d,12),0x18202a,S.dark)
}

// Diameter refers to the visible white dial. Passing the shared main
// material makes only the dial and hands dynamic, at one additional draw.
export function addHbfClock(batch,group,x,y,z,diameter,material){
  surround(batch,x,y,z,diameter)
  const start=8*60+12
  if(!material)return clockFace(batch,x,y,z,diameter,start,false)
  let minute=start,night=false
  const face=new Batch()
  clockFace(face,x,y,z,diameter,start,false)
  const mesh=face.mesh(material,group)
  mesh.name='Karlsruhe Hbf · Bahnhofsuhr'
  group.userData.updateClock=sim=>{
    const next=start+Math.floor(timetableTime(sim)/60)
    if(minute===next&&night===!!sim.night)return
    minute=next
    night=!!sim.night
    const b=new Batch()
    clockFace(b,x,y,z,diameter,minute,night)
    const {position,tone}=mesh.geometry.attributes
    position.array.set(b.p)
    tone.array.set(b.attr)
    position.needsUpdate=tone.needsUpdate=true
    mesh.geometry.computeVertexNormals()
  }
}

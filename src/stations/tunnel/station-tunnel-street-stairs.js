import * as T from 'three'
import { Batch,S,canvas } from '../../rendering/geometry.js'
import { stations } from '../../network/network.js'
import { scheduledDepartures } from '../../simulation/timetable.js'

// Street pavement, land cover and the terrain are streamed independently.
// A ray through the stone rim can see the real stairs below. Write the
// depth inside the 8 cm plinth above the pavement, keeping perspective,
// step ordering and foreground occlusion. This avoids cutting holes in
// three overlapping pavement layers or requiring a stencil attachment.
function stairMaterial(mat,run,left,right){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{...mat.uniforms,rim:{value:new T.Vector3(left,right,run)}},
    vertexShader:`
      attribute vec4 tone;
      attribute vec4 advance;
      uniform float uRainTime;
      varying vec3 vLocal,vEye,vNormal;
      flat varying vec4 vTone;
      void main(){
        vTone=tone;
        vNormal=normal;
        vLocal=position+advance.xyz*fract(uRainTime*advance.w);
        vec4 world=modelMatrix*vec4(vLocal,1.);
        vEye=(cameraPosition-world.xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform vec3 rim;
      uniform float uMirror,uLinear,uNight,uRain;
      uniform mat4 projectionMatrix;
      uniform sampler2D uNoise;
      varying vec3 vLocal,vEye,vNormal;
      flat varying vec4 vTone;
      void main(){
        vec3 eye=vLocal+vEye;
        float range=length(vEye);
        if(eye.y<=0.||uMirror>.5||range>144.)discard;
        float m=vTone.w;
        if(m==31.&&vLocal.y>.008)discard;
        gl_FragDepth=gl_FragCoord.z;
        if(vLocal.y<0.){
          vec2 gate=eye.xz-vEye.xz*(eye.y/vEye.y);
          float extent=mix(rim.x,rim.y,gate.y/rim.z);
          if(gate.y<.951 ||gate.y>rim.z-.14 ||abs(gate.x)>extent+.023)discard;
          float ratio=vEye.y/(eye.y-.0098*vLocal.y);
          gl_FragDepth=.5*(1.-projectionMatrix[2].z+projectionMatrix[3].z*gl_FragCoord.w*ratio);
        }
        vec3 view=normalize(vEye),n=normalize(vNormal);
        if(dot(n,view)<0.)n=-n;
        vec3 light=mix(vec3(.949,.964,.974),vec3(.474,.482,.515),uNight);
        float above=smoothstep(-5.4,.11,vLocal.y);
        float pool=.46+.54*cos(vLocal.z*2.52);
        float sun=.5+.5*above;
        vec3 col=vTone.rgb;
        if(m==7.){
          col*=1.-.2*uNight;
        }else{
          vec2 uv=abs(n.x)>.52?vLocal.zy:abs(n.y)>.52?vLocal.xz:vLocal.xy;
          float grain=texture2D(uNoise,uv*.402).y-.5;
          float ao=.81+.19*smoothstep(-4.3,.82,vLocal.y);
          float fill=.62+.24*n.y+.071*pool;
          if(m==4.||m==31.){
            vec3 ray=reflect(-view,n);
            float stripe=pow(abs(ray.z),11.);
            float warm=pow(max(0.,dot(ray,normalize(vec3(.33,.51,-.47)))),12.);
            col*=.779+.27*ray.y+.38*stripe;
            col+=vec3(.39,.343,.285)*warm;
            if(m==31.){
              float near=1.-smoothstep(.004,.023,fwidth(vLocal.x));
              col*=1.-.19*near*(1.+cos(vLocal.x*465.));
            }
          }else if(m==12.){
            float tone=texture2D(uNoise,uv*.065).r-.5;
            col*=.987+.128*tone+.16*grain;
            if(abs(n.y)<.2){
              float seam=abs(fract(uv.x*.5+.5)-.5);
              col*=1.-.245*(1.-smoothstep(.001,.002+fwidth(uv.x)*.5,seam));
            }
          }
          col*=light*(sun*fill+.15*above+.31*uNight*(.53+.47*pool))*ao;
          col+=.058*grain;
          // Warm bounce from the recessed light fittings under the street.
          col+=vec3(.081,.074,.056)*(1.-smoothstep(-2.87,-1.23,vLocal.y))
            *(.57+.43*pool)*(.48+.49*n.y);
          col*=1.-.27*smoothstep(rim.z-1.42,rim.z+2.9,vLocal.z);
        }
        gl_FragColor=vec4(clamp(col,0.,1.),1.);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  })
}

// The entrance display is shared by all flights in this tile. It uses
// the same offline GTFS feed as the platforms, with no synthetic ETAs.
function streetDisplay(id,mat){
  const map=canvas(864,284,()=>{})
  const title=stations[id]
  const g=map.image.getContext('2d')
  let previous
  function redraw(){
    const time=mat.uniforms.uTimetableTime.value,minute=Math.floor(time/60)
    if(previous===minute)return
    previous=minute
    g.fillStyle='#575b5c';g.fillRect(0,0,864,284)
    g.textAlign='center';g.fillStyle='#f2f1e7';g.font='600 28px Inter'
    g.fillText(title.name.toUpperCase(),432,36,794)
    g.fillStyle='#141719';g.fillRect(9,53,420,223);g.fillRect(435,53,420,223)
    const rows=scheduledDepartures(id,{time,limit:6})
    g.textBaseline='alphabetic'
    g.fillStyle='#ffb439'
    for(const [i,row] of rows.entries()){
      const x=i<3?19:445,y=108+68*(i%3)
      g.textAlign='left';g.font='600 31px Barlow'
      g.fillText(row.line,x,y,55)
      g.fillText(row.target,x+64,y,234)
      g.textAlign='right'
      g.fillText(row.when,x+393,y,89)
    }
    map.needsUpdate=true
  }
  map.userData.refresh=redraw
  redraw()
  return map
}

const steel=0xc6c8c8,rubber=0x262b30,light=0xfffaeb
const motion=31

// A few lanes have different starting levels. The dimensions are the
// measured distances from the open edge to the first step or comb plate.
const landing={
  219640989:[1.93,1.86,1.9],
  617823019:[4.86,1.89],
  620125885:[1.16,2.9],
  625803381:[3.8,.99]
}
function powerStair(b,adv,x,z,width,run,direction,slope,postSide){
  const r=Math.min(.59,(width-.23)*.5)
  const count=Math.ceil((run-z)/.343),step=(run-z)/count,rise=.176
  const centre=v=>x+slope*(v-z)
  const pt=(u,y,v)=>[centre(v)+u,y,v]
  const height=v=>-Math.max(0,v-z)*rise/step
  const lane=(u0,u1,y,from,to,color,m)=>b.quad(
    pt(u0,y,from),pt(u1,y,from),pt(u1,y,to),pt(u0,y,to),color,m)
  lane(-width*.5,width*.5,.014,.968,z,steel,S.steel)
  lane(-r,r,.021,z-.064,z,0xfcc734,S.light)
  const start=b.p.length/3
  for(let i=-1;i<=count;i++){
    const v=z+i*step,h=-i*rise
    lane(-r,r,h,v,v+step,0xadb5bc,motion)
    b.quad(pt(-r,h,v+step),pt(r,h,v+step),
      pt(r,h-rise,v+step),pt(-r,h-rise,v+step),0x525b60,motion)
    lane(-r,r,h+.003,v+step-.039,v+step,0xe0e2e3,motion)
  }
  const rate=direction*.5/Math.hypot(step,rise)
  while(adv.length<start*4)adv.push(0)
  for(let i=start;i<b.p.length/3;i++)adv.push(slope*step,-rise,step,rate)
  for(const s of [-1,1]){
    const u=s*(r+.048)
    const edge=(q,y,v)=>pt(u+q,y+height(v),v)
    for(const [a,end] of [[z-.567,z],[z,run]]){
      const strip=(y0,y1,color,material)=>{
        const rear=.115*s
        b.quad(edge(0,y0,a),edge(0,y1,a),edge(0,y1,end),edge(0,y0,end),color,material)
        b.quad(edge(rear,y0,a),edge(rear,y1,a),edge(rear,y1,end),edge(rear,y0,end),color,material)
        b.quad(edge(0,y1,a),edge(rear,y1,a),edge(rear,y1,end),edge(0,y1,end),color,material)
      }
      strip(-.238,.197,0x878e91,S.steel)
      strip(.194,.939,steel,S.steel)
      b.bar(edge(.059*s,.973,a),edge(.059*s,.973,end),.047,rubber,S.rubber,6)
      b.bar(edge(-.007*s,.232,a),edge(-.007*s,.232,end),.018,light,S.light,5)
    }
    // Rounded return of the rubber handrail at the comb plate.
    const tip=(k,offset=.059)=>edge(offset*s,.663+.308*Math.cos(k*Math.PI/9),z-.568-.303*Math.sin(k*Math.PI/9))
    const panels=[[],[]]
    for(let i=0;i<=9;i++){
      panels[0].push(tip(i,0))
      panels[1].push(tip(i,.115))
      if(i<9)b.bar(tip(i),tip(i+1),.048,rubber,S.rubber,6)
    }
    for(const panel of panels)b.fan(panel,steel,S.steel)
    b.loft(panels,steel,S.steel,false)
    b.box(u+x,.261,z-.43,.118,.043,.225,light,S.light)
    b.box(u+x,.317,z-.486,.129,.621,.178,0x858d90,S.steel)
  }
  const post=x+postSide*(r+.09)
  const v=Math.max(.148,z-1.153)
  b.box(post,.768,v,.128,1.536,.151,steel,S.steel)
  b.box(post,1.314,v-.08,.117,.355,.021,0x343d42,S.rubber)
  for(const k of [-1,1]){
    const active=k===direction
    const c=active?(k===1?0x45ff8e:0xff452c):0x434a4b
    b.bar([post,1.314-k*.074,v-.085],[post,1.314-k*.074,v-.106],.047,c,active?S.light:S.matte,10)
  }
  for(let i=0;i<4;i++){
    const y=1-.112*i
    b.bar([post,y,v-.076],[post,y,v-.086],.041,i===3?0xb6241e:0x1556ab,S.paint,9)
    b.bar([post-.019,y-.019,v-.087],[post+.019,y+.019,v-.087],.004,0xf5f4ee,0,4)
  }
}

function fixedStair(b,lo,hi,z,run){
  const mid=(lo(z)+hi(z))*.5
  const count=Math.max(11,Math.floor((run-z)/.312))
  const landing=count>=21?.863:0
  const half=Math.floor(count*.5),step=(run-z-landing)/count,rise=.167
  let v=z
  for(let i=0;i<count;i++){
    const next=v+step+(i===half-1?landing:0),y=-rise*i
    const a=lo(v),c=hi(v),u=lo(next),x=hi(next)
    b.quad([a,y,v],[c,y,v],[x,y,next],[u,y,next],0xccc6bb,S.concrete)
    b.quad([u,y,next],[x,y,next],[x,y-rise,next],[u,y-rise,next],0xaba498)
    b.quad([u,y+.003,next],[x,y+.003,next],[x,y+.003,next-.044],[u,y+.003,next-.044],0xdfdbcb)
    v=next
  }
  const tactile=(y,start,end,color)=>b.quad([lo(start),y,start],[hi(start),y,start],[hi(end),y,end],[lo(end),y,end],color)
  if(z>.974)tactile(.009,.96,z,0xcac5bb)
  tactile(.018,z-.651,z-.058,0xf3f1ea)
  for(let i=-3;i<=3;i++)b.box(mid+i*.044,.021,z*.5,.021,.014,z-.148,0xf5f3ed)
  const left=v=>lo(v)+.091,right=v=>hi(v)-.091
  const guides=[left,right]
  if(hi(z)-lo(z)>4.12)guides.push(v=>(lo(v)+hi(v))*.5)
  const intervals=[[Math.max(.15,z-.773),0],[z,0],[z+step*half,-half*rise]]
  if(landing)intervals.push([z+step*half+landing,-half*rise])
  intervals.push([run,-count*rise])
  for(const at of guides){
    for(let i=0;i<intervals.length;i++){
      const [v,y]=intervals[i]
      b.bar([at(v),y-.098,v],[at(v),y+.905,v],.023,steel,S.steel,5)
      if(!i)continue
      const [q,h]=intervals[i-1]
      const rail=(a,r,color,m)=>b.bar([at(q),h+a,q],[at(v),y+a,v],r,color,m,6)
      rail(.918,.037,steel,S.steel)
      rail(.886,.017,light,S.light)
    }
  }
}

export function streetStairs(f,{run,w,tail,thickness}){
  const {root,mat,row,yaw,pt,signs,text}=f
  const [id,osm,,,,,,lanes]=row
  const b=new Batch(),advance=[]
  const front=w*.5-thickness,rear=tail*.5-thickness
  const radius=v=>front+(rear-front)*v/run
  const end=run-.168
  const back=end+3.46
  const side=(sign,y,v)=>[sign*radius(v),y,v]
  for(const s of [-1,1]){
    b.quad(side(s,.071,.951),side(s,.071,back),side(s,-8,back),side(s,-8,.951),0xc0baaf,S.concrete)
  }
  // The headroom under the pavement varies with the exposed run.
  const lintel=Math.min(-.46,2.4-(run-1.8)*.484)
  const down=v=>lintel-(v-end)*.43
  b.quad(side(-1,.091,end),side(1,.091,end),side(1,lintel,end),side(-1,lintel,end),0xb9b2a7,S.concrete)
  b.quad(side(-1,lintel,end),side(1,lintel,end),side(1,down(back),back),side(-1,down(back),back),0xa8a297,S.concrete)
  b.quad(side(-1,down(back),back),side(1,down(back),back),side(1,-8,back),side(-1,-8,back),0x837f76,S.concrete)
  b.box(0,lintel,end-.054,rear*2,.104,.12,0x847f79)
  for(const v of [end+.42,end+2.27]){
    const y=down(v)-.058
    b.box(0,y,v,Math.min(1.7,rear*1.35),.051,.124,0x5e6060,S.steel)
    b.box(0,y-.031,v,Math.min(1.64,rear*1.3),.028,.105,0xfffaeb,S.light)
  }
  const gateWidth=Math.min(1.323,radius(back)-.154)
  b.box(0,down(back)-1.316,back-.045,gateWidth*2,2.58,.096,0x302f2c)
  for(let i=-1;i<=1;i++)b.box(i*gateWidth,down(back)-1.316,back-.108,.037,2.58,.058,0x9a9790,S.steel)
  b.box(0,down(back)-.224,back-.127,.34,.134,.023,0x48a687,S.light)
  // Out of range the narrow opening is a plain shadow under the rim.
  f.b.quad(side(-1,-.085,.942),side(1,-.085,.942),side(1,-.085,end),side(-1,-.085,end),0x4d4641)
  const units=lanes.split('')
  const escalators=units.filter(x=>x!=='s').length
  const width=lanes.includes('s')?Math.min(1.727,front*2*.396):front*2/escalators
  let lo=v=>-radius(v)
  const slope=(rear-front)/run
  for(let i=0;i<units.length;i++){
    const lane=units[i]
    const right=units.length-1-i
    const hi=lane==='s'?v=>radius(v)-width*right:lanes.includes('s')&&i>lanes.indexOf('s')?
      v=>radius(v)-width*right:v=>-radius(v)+width*(i+1)
    const landingZ=landing[osm]?.[i]??(lane==='s'?1.318:1.824)
    if(lane==='s')fixedStair(b,lo,hi,landingZ,back)
    else{
      const dz=slope*(i>lanes.indexOf('s')?1:-1)
      const postSide=units[i+1]&&units[i+1]!=='s'||i===0&&units[1]==='s'?1:-1
      powerStair(b,advance,(lo(landingZ)+hi(landingZ))*.5,landingZ,width,back,lane==='u'?-1:1,dz,postSide)
    }
    lo=hi
  }
  const widthBoard=Math.min(2.07,rear*1.52)
  f.b.box(0,.451,end-.075,widthBoard+.13,.787,.178,steel,S.steel)
  const key=id+'-departures'
  if(!text.has(key))text.set(key,streetDisplay(id,mat))
  signs.add(text.get(key),pt(0,.451,end-.175),widthBoard,.652,yaw+Math.PI)
  while(advance.length<4*b.p.length/3)advance.push(0)
  const mesh=b.mesh(stairMaterial(mat,run,front,rear),root)
  mesh.geometry.setAttribute('advance',new T.Float32BufferAttribute(advance,4))
  mesh.position.set(...pt(0,0,0))
  mesh.rotation.y=yaw
  mesh.name='Abgang '+id+' · '+osm
}

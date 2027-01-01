import * as T from 'three'
import { Batch, S, canvas, flush, random } from '../../rendering/geometry.js'
import { Details } from '../../world/scenery-atlas.js'
import { toPlan } from './plaza-survey.js'

// The long side of the square is almost, but not exactly, normal to the
// station entrance. In this frame u increases towards the Schlosshotel,
// v towards the trains. The front rim of the zoo arcade is at v = 0.64 m.
export const plazaY=11.412
export const yaw=Math.atan2(19.96,52.57)
export const datum=[171.225,plazaY,931.02]
const [stationU,stationV]=toPlan([datum[0],datum[2]])

export const brass=0xb89658, iron=0x343b3c, limestone=[1.49,1.25,.913], trim=[1.64,1.39,1.11]
export const shadow=[.801,.629,.454], plaster=[1.66,1.54,1.34], putty=[1.266,1.017,.725]
export const spraySurface=23

export function face(b,x,y,z,w,h,color,m=S.matte){
  const r=w/2,k=h/2
  b.quad([x-r,y-k,z],[x+r,y-k,z],[x+r,y+k,z],[x-r,y+k,z],color,m)
}

// Build side streets, shop returns and the bicycle stands in their own
// coordinates. Rotate only the new vertices to retain one static batch.
export function local(ctx,x,z,angle,fn,y=0){
  const layers=[ctx.b,ctx.glass,ctx.art,ctx.detail]
  const starts=layers.map(batch=>batch.p.length)
  fn()
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let n=0;n<layers.length;n++){
    const p=layers[n].p
    for(let i=starts[n];i<p.length;i+=3){
      const u=p[i],v=p[i+2]
      p[i]=x+c*u-s*v
      p[i+1]+=y
      p[i+2]=z+s*u+c*v
    }
  }
}

// plazaGround() raises the paved strip around the tracks by 14.6 cm.
// The two local bearings differ by under 0.5 mm over 100 m. Conform each
// wheel and foot to the ramps and the 12 mm step onto the station porch.
export function followPaving({b,glass,art,detail}){
  for(const {p} of [b,glass,art,detail]){
    for(let i=0;i<p.length;i+=3){
      const u=stationU+p[i],v=stationV+p[i+2]
      const rise=v< -55||v> -9?0:.002+.144*Math.min(1,(v+55)/9,(-9-v)/5)
      p[i+1]+=Math.abs(u-.54)<7.67&&v> -16.13?Math.max(.012,rise):rise
    }
  }
}

export function print(p,line,x,y,w,font,fill='#232729'){
  p.fillStyle=fill
  p.textAlign='center'
  p.textBaseline='middle'
  p.font=font
  p.fillText(line,x,y,w)
}

// The little business signs, neon lettering and ironwork are drawn once.
// Use one atlas so a row of shops costs the same number of draws as one sign.
class Artwork extends Batch {
  constructor(){
    super()
    this.tiles=new Map()
    this.refs=[]
  }
  tile(key,width,height,paint){
    if(!this.tiles.has(key))this.tiles.set(key,{width,height,paint})
  }
  stamp(key,a,b,c,d,material=S.matte,tone=0xffffff){
    this.refs.push(key)
    this.quad(a,b,c,d,tone,material)
  }
  panel(key,x,y,z,w,h,m=S.matte,tone=0xffffff){
    this.stamp(key,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],m,tone)
  }
  label(line,x,y,z,w,h,bg='#fbf8ee',fg='#212628',font='bold 37px Arial',m=S.matte){
    const key=[line,bg,fg,font].join('/')
    const width=Math.min(512,Math.max(96,Math.round(64*w/h)))
    this.tile(key,width,64,(p,W,H)=>{
      if(bg){p.fillStyle=bg;p.fillRect(0,0,W,H)}
      print(p,line,W/2,H*.535,W*.91,font,fg)
    })
    this.panel(key,x,y,z,w,h,m,[1.61,1.51,1.34])
  }
  *finish(root,mat){
    const width=2048
    for(const key of this.refs)if(!this.tiles.has(key))throw new Error('Missing artwork for '+key)
    // Fit narrow vertical signs beside the wide strips of lettering. Each
    // entry records the first free row of an eight-pixel-wide column.
    const skyline=new Uint16Array(width/8)
    const sorted=[...this.tiles.values()].sort((a,b)=>b.height-a.height)
    for(const t of sorted){
      const span=Math.ceil(t.width/8)+1
      let start=0,row=Infinity
      for(let i=0;i+span<=skyline.length && row>0;i++){
        let y=0
        for(let j=i;j<i+span && y<row;j++)y=Math.max(y,skyline[j])
        if(y<row){row=y;start=i}
      }
      t.x=8*start+4;t.y=row+4
      skyline.fill(row+t.height+8,start,start+span)
    }
    const height=T.MathUtils.ceilPowerOfTwo(Math.max(...skyline))
    const map=canvas(width,height,()=>{},true)
    const p=map.image.getContext('2d')
    for(const [i,t] of sorted.entries()){
      p.save()
      p.translate(t.x,t.y)
      p.beginPath();p.rect(0,0,t.width,t.height);p.clip()
      t.paint(p,t.width,t.height)
      p.restore()
      if(i%6===5||i===sorted.length-1){
        flush(p)
        yield
      }
    }
    map.colorSpace=T.NoColorSpace
    const coords=[]
    for(const key of this.refs){
      const t=this.tiles.get(key)
      const l=(t.x+1)/width,r=(t.x+t.width-1)/width
      const top=1-(t.y+1)/height,bottom=1-(t.y+t.height-1)/height
      coords.push(l,bottom,r,bottom,r,top,l,top)
    }
    // Same display-space colours, fog and day/night lighting as geometry.js.
    const main=/void\s+main\s*\(\s*(?:void\s*)?\)\s*\{/
    // Let highlights climb the jets and fall through the surrounding mist.
    // The fountain shares the atlas and simulation clock with the scene.
    const spray=this.tiles.has('spray')?`
      if(vT.w>${spraySurface-.5}){
        float speed=mix(-.57,.54,smoothstep(.57,.93,ink.r));
        float bubbles=texture2D(uNoise,vec2(vP.x+vP.z,vP.y)*.49-vec2(0.,speed*uRainTime)).r;
        ink.rgb*=.79+.52*bubbles;
        ink.a*=.44+.94*bubbles;
      }`:''
    const material=new T.ShaderMaterial({
      uniforms:{...mat.main.uniforms,uInk:{value:map},uInkDepth:{value:false}},
      vertexShader:'varying vec2 vInk;\n'+mat.main.vertexShader.replace(main,'$&\n vInk=uv;'),
      fragmentShader:'varying vec2 vInk; uniform sampler2D uInk; uniform bool uInkDepth;\n'+mat.main.fragmentShader
        .replace(main,`$&\n vec4 ink=texture2D(uInk,vInk);${spray}
          if(ink.a<.39) discard;
          if(uInkDepth){gl_FragColor=vec4(0.);return;}`)
        .replaceAll('vT.rgb','(vT.rgb*ink.rgb)'),
      side:T.DoubleSide
    })
    // Preserve the openings in the railings and wheels in the shadow pass.
    material.allowOverride=false
    material.onBeforeRender=(_,scene)=>{
      material.uniforms.uInkDepth.value=!!scene.overrideMaterial?.isMeshDepthMaterial
    }
    // The shared dispose() routine also releases a local material's map.
    material.map=map
    const mesh=this.mesh(material,root)
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
    mesh.name='Bahnhofplatz · Schrift und Ziergitter'
    return mesh
  }
}

export function createSquare(){
  return {b:new Batch(),glass:new Batch(),art:new Artwork(),detail:new Details(),rand:random(1913)}
}

// Semicircular cut-out between two jambs, with a solid underside. Leave
// the central opening empty, including on the rear face of the colonnade.
export function arch(b,x,z,r,spring,top,depth,stone,soffit=putty){
  const k=16
  const p=(j,d,up)=>{
    const a=j*Math.PI/k
    return [x-r*Math.cos(a),up?top:spring+r*Math.sin(a),z-d]
  }
  for(let i=0;i<k;i++){
    for(const d of [0,depth])
      b.quad(p(i,d),p(i+1,d),p(i+1,d,true),p(i,d,true),stone)
    b.quad(p(i,0),p(i+1,0),p(i+1,depth),p(i,depth),soffit)
  }
}

export function urn(b,x,y,z,s=1){
  const a=(h)=>[x,y+h*s,z]
  for(const [h,r,k,t] of [[0,.22,.11,.21],[.11,.16,.22,.11],[.22,.11,.42,.24],
    [.42,.24,.58,.21],[.58,.24,.63,.24],[.63,.19,.75,.084],[.75,.075,.82,.055]]){
    b.bar(a(h),a(k),r*s,h===.58?trim:putty,S.matte,8,t*s)
  }
}

export function plant({b,detail,rand},x,y,z,scale=.65){
  const h=scale*(.86+.25*rand())
  b.bar([x,y,z],[x,y+h*.68,z],.024,0x64513c,S.matte,4)
  for(let k=0;k<3;k++){
    const a=k*2.095+rand()*.4,u=Math.cos(a)*scale*.44,v=Math.sin(a)*scale*.44
    detail.stamp('wild',[x-u,y,z-v],[x+u,y,z+v],[x+u,y+h,z+v],[x-u,y+h,z-v],
      k===2?0xa9bf61:0x71924a,22)
  }
}

export function ironwork(art,x,y,z,w,h){
  art.tile('railings',256,96,p=>{
    p.strokeStyle='#30373b';p.lineWidth=5
    p.beginPath();p.moveTo(0,4);p.lineTo(256,4);p.moveTo(0,92);p.lineTo(256,92)
    for(let i=0;i<5;i++){
      const u=3+i*62.5
      p.moveTo(u,4);p.lineTo(u,92)
      if(i<4){
        p.moveTo(u+59,47)
        p.ellipse(u+31,47,28,40,0,0,Math.PI*2)
      }
    }
    p.stroke()
  })
  art.panel('railings',x,y,z,w,h)
}

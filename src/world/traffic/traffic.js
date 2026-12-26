import * as T from 'three'
import { Batch } from '../../rendering/geometry.js'
import { vehicles, body, axle } from './traffic-vehicles.js'
import { TrafficFlow, signalState } from './traffic-motion.js'
import { signalDrop } from './traffic-roads.js'
import { roadPose } from './traffic-chassis.js'
import { pavementPatch,patchVertex } from './traffic-shadows.js'

const ground=11.334
const main=/void\s+main\s*\(\s*(?:void\s*)?\)\s*\{/

// Share the scene's paint, glass, sky, fog and street lighting. Only the
// vertex transform and the per-vehicle finishes differ from a static Batch.
function fleetMaterial(mat){
  if(!mat.main.isShaderMaterial)return mat.main
  const vertexShader=/* glsl */ `
    attribute vec4 tone, finish;
    attribute vec2 action;
    varying vec4 vT;
    varying vec3 vP,vWorld,vN,vEye,vWorldNormal;
    varying float vCoverage;
    uniform float uNight;
    void main(){
      mat4 placement=modelMatrix*instanceMatrix;
      vP=position;
      vN=normal;
      vWorldNormal=mat3(placement)*normal;
      vec4 p=placement*vec4(position,1.);
      vWorld=p.xyz;
      vEye=(cameraPosition-p.xyz)*mat3(placement);
      vCoverage=finish.a;
      vT=tone;
      if(tone.r<0.)vT.rgb=finish.rgb;
      if(tone.a==7.){
        bool red=tone.r>.65&&tone.g<.31;
        bool lamp=red||(tone.g>.87&&tone.b>.82);
        if(red)vT.rgb=mix(vec3(.58,.066,.042),vec3(1.,.181,.101),max(action.x,.44*uNight));
        if(lamp&&position.x*action.y>.35)vT.rgb=vec3(1.,.58,.056);
      }
      if(tone.a>=30.){
        float index=tone.a-30.;
        bool on=index==action.x||(action.x==3.&&index<2.);
        vT=vec4(tone.rgb*(on?1.:.128),7.);
      }
      gl_Position=projectionMatrix*viewMatrix*p;
    }`
  const fragmentShader='varying float vCoverage;\n'+mat.main.fragmentShader.replace(main,`$&
    if(vCoverage<.999 && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vCoverage)discard;`)
  return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:mat.main.uniforms,side:T.DoubleSide})
}

// Underbody contact, dipped beams and wet-road tail reflections use one
// ground patch per vehicle. No extra light sources or shadow maps are needed.
function pavementMaterial(mat){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide,
    uniforms:mat.main.uniforms,
    vertexShader:patchVertex,
    fragmentShader:/* glsl */`
      varying vec4 vSize;
      varying vec2 vGround;
      uniform float uNight,uRain,uMirror,uLinear;
      void main(){
        if(uMirror>.5)discard;
        float x=abs(vGround.x),z=vGround.y;
        vec2 d=max(vec2(0.),abs(vGround)-vSize.xy+vec2(.24,.41));
        float shadow=1.-smoothstep(.0,1.08,length(d));
        float ahead=max(0.,-z-vSize.y);
        float behind=max(0.,z-vSize.y);
        float spread=.47+ahead*.218;
        float beam=(1.-smoothstep(.065,1.18,abs(x-vSize.x*.63)/spread))
          *smoothstep(.07,1.84,ahead)*(1.-smoothstep(1.3,15.,ahead));
        beam*=.62+.38/(1.+ahead*.24);
        float tail=(1.-smoothstep(.0,.56+behind*.19,abs(x-vSize.x*.72)))
          *smoothstep(.0,.63,behind)*(1.-smoothstep(.47,3.8,behind));
        float lit=max(uNight,.35*uRain);
        float white=beam*lit*.137,red=tail*lit*(.081+.192*vSize.z)*(.48+.52*uRain);
        float contact=shadow*.76;
        vec3 col=(vec3(.014,.02,.026)*contact+vec3(.906,.957,1.)*white+
          vec3(1.,.093,.036)*red)/max(.001,contact+white+red);
        gl_FragColor=vec4(col,(contact+white+red)*vSize.w);
        if(uLinear>.5)gl_FragColor=sRGBTransferEOTF(gl_FragColor);
      }`
  })
}

function lampMaterial(mat){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{...mat.main.uniforms,uGlow:{value:mat.flare}},
    vertexShader:/* glsl */`
      attribute vec4 finish;
      uniform float uNight,uRain;
      varying vec2 vUv;
      varying vec3 vLight;
      void main(){
        mat4 pose=modelViewMatrix*instanceMatrix;
        vec4 p=pose[3];
        float facing=dot(normalize(-p.xyz),-pose[2].xyz)*sign(finish.w);
        float brightness=.121+.438*uNight+.087*uRain;
        vLight=finish.rgb*smoothstep(.03,.84,facing)*brightness;
        float size=abs(finish.w)*(.67+.21*uRain+.235*uNight+.0021*length(p.xyz));
        p.xy+=position.xy*size;
        p.z+=.028;
        vUv=uv;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D uGlow;
      varying vec2 vUv;
      varying vec3 vLight;
      void main(){gl_FragColor=vec4(vLight,texture2D(uGlow,vUv).a);}
    `
  })
}

function signalLenses(){
  // Mount on the forward face of the octagonal housings in roads-objects.js.
  const b=new Batch()
  for(let i=0;i<3;i++){
    const ring=[]
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      ring.push([-.172,3.17-i*.288+.107*Math.cos(a),.107*Math.sin(a)])
    }
    b.fan(ring,[0xff412c,0xffb925,0x53e695][i],30+i)
  }
  return b
}

function geometry(batch,material){
  const temp=new T.Group()
  return batch.mesh(material,temp).geometry
}

function instances(group,name,geometry,material,max,actions=false){
  const mesh=new T.InstancedMesh(geometry,material,max)
  const finish=new T.InstancedBufferAttribute(new Float32Array(max*4),4)
  const action=actions?new T.InstancedBufferAttribute(new Float32Array(max*2),2):null
  mesh.name=name
  geometry.setAttribute('finish',finish)
  if(action)geometry.setAttribute('action',action)
  // Instance bounds move every frame. TrafficFlow has already culled at
  // 298 m, inside the world tile radius even on lower quality settings.
  mesh.frustumCulled=false
  mesh.count=0
  mesh.visible=false
  const attributes=[mesh.instanceMatrix,...Object.values(geometry.attributes).filter(a=>a.isInstancedBufferAttribute)]
  for(const a of attributes)a.setUsage(T.DynamicDrawUsage)
  group.add(mesh)
  return {
    mesh,
    add(matrix,r,g,b,a,brake,turn){
      if(mesh.count>=max)return
      const i=mesh.count++
      mesh.setMatrixAt(i,matrix)
      finish.setXYZW(i,r,g,b,a)
      if(action)action.setXY(i,brake,turn)
    },
    commit(){
      mesh.visible=mesh.count>0
      if(!mesh.visible)return
      for(const a of attributes){
        a.clearUpdateRanges()
        a.addUpdateRange(0,mesh.count*a.itemSize)
        a.needsUpdate=true
      }
    }
  }
}

function renderer(mat,group){
  const surface=fleetMaterial(mat),batches=new Map()
  const make=(key,geo,material,size,actions=false)=>{
    const batch=instances(group,key,geo,material,size,actions)
    batches.set(key,batch)
    return batch
  }
  const plane=()=>new T.PlaneGeometry(1,1)
  const patch=pavementPatch(512)
  const pools=make('Road reflections',patch.geometry,pavementMaterial(mat),512)
  const lights=make('Running lights',plane(),lampMaterial(mat),2048)
  const signals=make('Traffic signals',geometry(signalLenses(),surface),surface,160,true)
  const pose=new T.Matrix4(),local=new T.Matrix4(),part=new T.Matrix4(),spin=new T.Matrix4()
  const color=new T.Color()
  function model(car,detail){
    // Only the nearest body shows the text of a vehicle's own display.
    const own=detail===2&&car.spec.sign,spec=own?car.spec:vehicles[car.kind]
    const name=spec.kind+' '+detail+(own?' '+own.join(' '):'')
    if(batches.has(name))return batches.get(name)
    // A negative red component marks the body panels for per-instance paint.
    const batch=detail===3?axle(spec):body(spec,[-1,0,0],detail)
    return make(name,geometry(batch,surface),surface,detail===3?256:192,true)
  }
  return (flow,sim)=>{
    const {head,cars,posts}=flow
    // Keep instance translations close to the camera. The containing scene
    // already subtracts its floating origin from this group's world matrix.
    group.position.set(head.x,ground,head.z)
    for(const batch of batches.values())batch.mesh.count=0
    for(const p of posts){
      pose.makeRotationY(-p.angle).setPosition(p.x-head.x,11.3-ground-signalDrop(p.x,p.z,p.angle),p.z-head.z)
      signals.add(pose,1,1,1,1,signalState(p.id,p.phase,sim.time),0)
    }
    for(const car of cars){
      const {x,z,paint,spec,angle,dist,brake,opacity}=car
      const level=dist<42?2:dist<115?1:0
      const blink=(sim.time+car.lane.id*.347)%.77<.37?car.turn:0
      const chassis=roadPose(car),height=chassis.height-ground
      pose.makeRotationY(angle).multiply(local.makeRotationX(chassis.pitch))
        .multiply(local.makeRotationZ(chassis.roll)).setPosition(x-head.x,height,z-head.z)
      color.setHex(paint,T.LinearSRGBColorSpace)
      model(car,level).add(pose,color.r,color.g,color.b,opacity,+brake,blink)
      if(level===2){
        const wheels=model(car,3)
        const r=spec.wheelRadius
        spin.makeRotationX(-car.s/r)
        for(let i=0;i<spec.axles.length;i++){
          const {roll}=i?chassis.rear:chassis.front
          local.makeRotationZ(roll).multiply(spin).setPosition(-r*Math.sin(roll),r*Math.cos(roll),spec.axles[i])
          part.multiplyMatrices(pose,local)
          wheels.add(part,1,1,1,opacity,0,0)
        }
      }
      patch.place(pools.mesh.count,car,sim.night?1:sim.rain?.62:0)
      local.makeRotationY(angle).setPosition(x-head.x,height,z-head.z)
      pools.add(local,spec.width/2,car.half,+brake,opacity)
      if(dist>218||!sim.night&&!sim.rain&&dist>80)continue
      for(const side of [-1,1])for(const rear of [false,true]){
        const [u,h,v]=rear?spec.tails:spec.lights
        local.makeTranslation(side*u,h,v)
        part.multiplyMatrices(pose,local)
        const gain=opacity*(rear?(brake?.98:.52):1)
        if(blink===side)lights.add(part,gain,.54*gain,.03*gain,rear?-1.07:1.07)
        else if(rear)lights.add(part,gain,.062*gain,.018*gain,brake?-1.46:-.86)
        else lights.add(part,gain,.972*gain,.89*gain,1.73)
      }
    }
    for(const batch of batches.values())batch.commit()
  }
}

export function buildTraffic(mat){
  const group=new T.Group(),flow=new TrafficFlow()
  group.name='Straßenverkehr'
  let draw
  group.userData.update=sim=>{
    group.visible=flow.update(sim)
    group.userData.vehicles=flow.cars.length
    if(!group.visible)return
    if(!draw)draw=renderer(mat,group)
    draw(flow,sim)
  }
  return group
}

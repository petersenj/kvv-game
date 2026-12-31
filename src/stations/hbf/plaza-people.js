import { complete } from '../../shared/steps.js'
import * as T from 'three'
import { passenger,writePose,distantIndices } from '../../passengers/passengers.js'

// Plaza coordinates in metres, relative to the portico in plaza-survey.js.
// The paved strips rise towards the tracks. The floor continues through
// the three open doors to the concourse behind the station frontage.
function paving(x,z){
  if(Math.abs(x-.54)<7.67&&z>5.18)return -.044
  const square=z<-55||z>-9?-.088:-.086+.144*Math.min(1,(z+55)/9,(-9-z)/5)
  return Math.abs(x-.54)<7.67&&z>-16.13?Math.max(-.076,square):square
}

// For the wider view, combine sub-pixel seam, hair and shoe details. Weld
// vertices within each moving part only, preserving every joint's freedom.
const models=new Map()
export function personModel(k,pose){
  const key=k+'-'+pose
  if(models.has(key))return models.get(key)
  const src=passenger(k,pose),sections=[]
  const remap=new Uint16Array(src.position.length/3)
  const position=[],normal=[],tone=[],index=[]
  let start=0,upper=0
  for(const section of src.sections){
    const grid=new Map()
    // At plaza distances, merge the new eyelid and finger contours back
    // into the silhouette. Keep wrists and sleeves on their own joints.
    const size=section.part==='head'?.021:.038
    const cell=n=>Math.round(n/size)
    for(let i=start;i<section.end;i+=3){
      const p=src.position
      const hash=cell(p[i])*16384+cell(p[i+1])*128+cell(p[i+2])
      let target=grid.get(hash)
      if(target===undefined){
        target=position.length/3
        grid.set(hash,target)
        position.push(p[i],p[i+1],p[i+2])
        normal.push(src.normal[i],src.normal[i+1],src.normal[i+2])
        const t=i/3*4
        tone.push(src.tone[t],src.tone[t+1],src.tone[t+2],src.tone[t+3])
      }
      remap[i/3]=target
    }
    start=section.end
    if(start===src.upper)upper=position.length
    sections.push({...section,end:position.length})
  }
  for(let i=0;i<src.index.length;i+=3){
    const a=remap[src.index[i]],b=remap[src.index[i+1]],c=remap[src.index[i+2]]
    if(a!==b&&b!==c&&a!==c)index.push(a,b,c)
  }
  const model={k,pose,sections,upper,base:src.base,position:Float32Array.from(position),normal:Float32Array.from(normal),
    tone:Float32Array.from(tone),index:Uint16Array.from(index)}
  model.far=distantIndices(model.position,model.index,sections)
  models.set(key,model)
  return model
}

// Match the pivots in writePose. In the support phase the ankle travels
// backwards relative to the hip at exactly the walker's speed. During the
// swing it lifts and comes forward. Solve each two-segment leg to that point.
const thigh=Math.hypot(.431,.036),calf=Math.hypot(.379,.036)
const upperTilt=Math.atan2(.036,.431),lowerTilt=Math.atan2(.036,.379)
function step(leg,t,reach,dip){
  const swing=t>1,u=swing?t-1:t
  const x=reach*(swing?Math.cos(u*Math.PI):2*u-1)
  const down=.81-dip*Math.cos(u*Math.PI)**2-(swing?.089*Math.sin(u*Math.PI):0)
  const bend=Math.acos(T.MathUtils.clamp((x*x+down*down-thigh*thigh-calf*calf)/(2*thigh*calf),-1,1))
  const angle=Math.atan2(x,down)-Math.atan2(calf*Math.sin(bend),thigh+calf*Math.cos(bend))
  leg.hip=angle+upperTilt
  leg.knee=bend-upperTilt-lowerTilt
}

// Both directions on a promenade form a loop, so no one teleports at
// either end. Redistribute samples along the curve for a steady foot speed.
export function promenade(points,speed,floor=paving){
  const path=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)),true)
  path.arcLengthDivisions=1200
  const length=path.getLength(),n=Math.ceil(length/.18)
  const samples=path.getSpacedPoints(n)
  return {speed,length,pose(p,time){
    const travel=time*speed+p.start
    const d=(travel%length)/length*n,i=Math.floor(d),t=d-i
    const a=samples[i],b=samples[i+1]
    const prev=samples[(i+n-1)%n],next=samples[(i+2)%n]
    const dx=b.x-prev.x+(next.x-a.x-b.x+prev.x)*t
    const dz=b.z-prev.z+(next.z-a.z-b.z+prev.z)*t
    const u=p.side/Math.hypot(dx,dz)
    p.x=a.x+(b.x-a.x)*t+dz*u
    p.z=a.z+(b.z-a.z)*t-dx*u
    p.yaw=Math.atan2(dz,-dx)
    p.floor=floor(p.x,p.z)
    const cycle=travel/(p.scale*2*p.reach)
    const phase=cycle%2
    p.pace=cycle*Math.PI
    step(p.steps[0],(phase+1)%2,p.reach,p.dip)
    step(p.steps[1],phase,p.reach,p.dip)
  }}
}

function* travellers(){
  const people=[]
  function* flow(points,speed,spacing){
    const path=promenade(points,speed)
    for(const [at,k,side=0,cases=false] of spacing){
      const scale=.923+(k*37+people.length*13)%127/1000
      const model=personModel(k,cases?'rolling':'walking')
      const hipSwing=.385+((k*7+people.length)%6)*.011
      people.push({model,scale,path,side,start:path.length*at,steps:[{},{}],
        reach:.81*Math.sin(hipSwing),dip:.81*(1-Math.cos(hipSwing))})
      yield
    }
  }
  // The southern edge of platform 21 and the KVV customer office.
  yield* flow([[-80,-14.9],[-64,-15.73],[-43,-15.42],[-28,-15.48],[-15,-15.92],[-9,-15.66],
    [-7.65,-14.74],[-10,-13.77],[-21,-13.88],[-39,-12.85],[-63,-12.3],[-79,-12.58],[-82,-13.77]],1.24,
    [[.06,5],[.12,2,0,true],[.218,1,.45],[.22,7,-.45],[.33,4],[.368,9,0,true],[.46,8],[.54,10],[.62,3],[.746,11],[.82,6,0,true],[.88,0],[.96,9]])
  // Through two open station doors and past the snack counter.
  yield* flow([[-2.56,13],[-2.55,5.69],[-2.38,-5],[-2.19,-13],[-1.68,-15.33],[.4,-16.3],[3.3,-14.28],
    [3.8,-6.3],[3.62,5.52],[3.66,11],[3.4,16.45],[.55,18.1],[-2.33,16.52]],1.36,
    [[.01,2],[.13,5,0,true],[.24,10],[.302,0],[.42,3,0,true],[.54,7],[.66,1],[.71,4,0,true],[.84,8],[.94,9]])
  // Along the city side of platform 24, towards the Stadtgarten and hotel.
  yield* flow([[-88,-45.12],[-63,-44.18],[-34,-44.56],[-7,-44.35],[13,-44.61],[42,-44.57],[69,-44.59],
    [89,-44.94],[94,-47.12],[90,-50.73],[67,-51.1],[38,-50.74],[9,-50.52],[-7,-50.12],
    [-15.6,-47.19],[-24.4,-50.34],[-32,-49.95],[-40.4,-47.32],[-49,-49.84],[-63,-50.7],
    [-87,-50.17],[-94,-48.99],[-96,-46.32]],1.29,
    [[.017,0],[.053,6],[.093,3,.48,true],[.094,1,-.48],[.12,4],[.137,5,0,true],[.169,9,-.51],[.17,0,.51],[.203,8],[.232,9],[.284,10],[.347,2],[.427,0],
     [.48,4],[.543,7],[.611,6,.45],[.612,10,-.45],[.663,3],[.74,5],[.804,1],[.853,4],[.866,7],[.919,9],[.979,11]])
  // The KVV office separates the walk along the west wing from the tram.
  yield* flow([[-65,-7.2],[-57,-6.27],[-49,-8.3],[-38,-7.11],[-28,-7.8],[-23.34,-5.012],[-16.4,-4.28],[-11.48,-3.87],
    [-9.12,-4.84],[-9.2,-8.65],[-7.26,-9.41],[-6.38,-6.84],[-7.66,-2.71],[-16,-1.7],[-36,-2.42],[-58,-2.86],[-67,-4.71]],1.13,
    [[.06,5,0,true],[.105,9],[.186,0,.46],[.188,1,-.46],[.23,7],[.32,3,0,true],[.391,6],
     [.459,11],[.55,4],[.59,2],[.669,4],[.717,8,.48],[.719,9,-.48],[.836,10,0,true],[.89,11]])
  // Pass between the DB bicycle stands and the east wing.
  yield* flow([[5.25,-1.1],[5.16,-2.73],[8.2,-3.3],[15.98,-3.73],[24.88,-3.85],[44,-4.05],[61,-3.72],
    [67,-3],[68,-1.34],[63,-.69],[47,-.91],[19,-1.49],[8,-1.78]],1.42,
    [[.03,4],[.067,11,0,true],[.116,8],[.127,9],[.235,5],[.308,0],[.479,2],[.561,3],
     [.673,4,0,true],[.79,1],[.852,7],[.885,10],[.962,0,0,true]])
  // In front of the zoo arcade. Avoid the bollards and outdoor café.
  yield* flow([[44,-56.76],[50,-58.63],[62,-58.01],[75,-58.14],[85,-57.99],[88,-56.48],
    [85.32,-55.49],[81,-56.62],[66,-55.49],[50,-55.21]],1.11,
    [[.016,6],[.074,7],[.132,0,.49],[.134,5,-.49],[.28,8],[.39,4],[.56,6],[.71,3],[.85,10]])
  // A few people reading, talking and waiting away from the tram platforms.
  for(const [x,z,yaw,k,pose='idle'] of [
    [-34.6,-10.51,.12,3,'chat'],[-35.75,-10.24,2.77,6,'chat'],[-35.17,-9.47,-1.42,10],
    [-23.26,-9.56,2.9,8],[-13.54,-8.41,1.56,9],
    [-51.29,-47.69,2.89,8],[-50.09,-47.49,.18,0,'chat'],[-11.21,-46.77,1.3,1,'phone'],
    [-64.37,-47.31,2.76,3],[-63.26,-46.89,-.17,6,'chat'],[-63.59,-48.07,1.14,1],
    [17.36,-41.54,1.45,0,'phone'],[20.55,-41.59,1.64,4],
    [9.51,-9.8,1.18,7,'phone'],[8.17,-6.79,.11,5],
    [50.04,-40.63,2.92,8],[51.22,-40.25,-.16,9,'chat']
  ])people.push({model:personModel(k,pose==='chat'?'idle':pose),x,z,yaw,
    scale:.935+.01*k,floor:paving(x,z),talking:pose==='chat'})
  return people
}

export const buildPlazaPeople=(...args)=>complete(plazaPeopleSteps(...args))

export function* plazaPeopleSteps(mat){
  const root=new T.Group(),g=new T.BufferGeometry(),people=yield* travellers()
  root.name='Bahnhofplatz · Reisende und Fußgänger'
  let total=0,count=0,far=0
  for(const p of people){
    p.offset=total
    total+=p.model.position.length
    count+=p.model.index.length
    far+=p.model.far.length
  }
  const indices=new (total/3>65535?Uint32Array:Uint16Array)(count+far)
  const tone=new Float32Array(total/3*4)
  let next=0,distant=count
  for(const {model,offset} of people){
    tone.set(model.tone,offset/3*4)
    for(const i of model.index)indices[next++]=i+offset/3
    for(const i of model.far)indices[distant++]=i+offset/3
    yield
  }
  g.setIndex(new T.BufferAttribute(indices,1))
  g.setAttribute('tone',new T.BufferAttribute(tone,4))
  for(const key of ['position','normal'])g.setAttribute(key,new T.BufferAttribute(new Float32Array(total),3).setUsage(T.DynamicDrawUsage))
  g.boundingSphere=new T.Sphere(new T.Vector3(0,1,-19),113)
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:mat.shadow,transparent:true,opacity:.81,depthWrite:false}),people.length)
  shadows.boundingSphere=g.boundingSphere.clone()
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const mesh=new T.Mesh(g,mat.main)
  g.setDrawRange(0,count)
  mesh.onBeforeRender=(_,scene,camera)=>{
    const elevation=Math.abs(camera.matrixWorld.elements[13]-mesh.matrixWorld.elements[13])
    if(camera.isOrthographicCamera||elevation>5.1*camera.projectionMatrix.elements[5])g.setDrawRange(count,far)
    else g.setDrawRange(0,count)
  }
  mesh.userData.reflectionRange=shadows.userData.reflectionRange=40
  mesh.userData.reflectionDistance=shadows.userData.reflectionDistance=({x,z})=>
    Math.sqrt(people.reduce((least,p)=>Math.min(least,(p.x-x)**2+(p.z-z)**2),Infinity))
  root.add(mesh,shadows)
  const tx=new T.Object3D()
  let last=-1
  function pose(time){
    const frame=Math.floor(time*30)
    if(frame===last)return
    for(let i=0;i<people.length;i++){
      const p=people[i]
      if(p.path){
        p.path.pose(p,time)
        writePose(p,g.attributes,p.x,p.z,p.yaw,p.pace,1)
      }else if(last===-1)writePose(p,g.attributes,p.x,p.z,p.yaw)
      else{
        writePose(p,g.attributes,p.x,p.z,p.yaw,0,0,time)
        continue
      }
      tx.position.set(p.x,p.floor+.014,p.z)
      tx.rotation.set(-Math.PI/2,p.yaw,0,'YXZ')
      tx.scale.set(1.09,p.model.pose==='rolling'?1.42:1.04,1)
      tx.updateMatrix()
      shadows.setMatrixAt(i,tx.matrix)
    }
    last=frame
    g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=shadows.instanceMatrix.needsUpdate=true
  }
  pose(0)
  let route,stop
  root.userData.update=sim=>{
    if(route!==sim.service){
      route=sim.service
      stop=route?.stops.find(q=>q.id==='k89')
    }
    root.visible=!stop||Math.abs(sim.s-stop.pos)<215
    if(root.visible)pose(sim.time)
  }
  return root
}

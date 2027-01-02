import * as T from 'three'
import { atPlatform,stopTarget } from '../simulation/boarding.js'
import { sweep } from './passenger-surface.js'
import { legs, boardingSteps } from './passenger-legs.js'
import { passengerFace } from './passenger-face.js'
import { coatMesh,device,sleeves } from './passenger-clothes.js'
import { Batch, S, tint, random } from '../rendering/geometry.js'
import { clamp, smooth } from '../shared/math.js'
import { complete } from '../shared/steps.js'
import { doorDuration, dwell } from '../simulation/boarding.js'

// People are modelled in metres facing local -X. The same geometry describes
// seated, standing and moving poses, with independent hip, knee and arm joints.
const coats=[0x476879,0xc08643,0x434752,0x7d3940,0x788365,0x42618a,0xc1ab90,0x223342,0x356866,0x6a5565,0xa65a38,0x384759]
const trousers=[0x343e50,0x445667,0x2d3037,0x685f52,0x324b69]
const hair=[0x443329,0x302320,0xb68451,0x98908b,0x593929,0x352522,0x784c38]
const skin=[0xd69973,0xbe805b,0xe3b494,0x996145,0xe5ac85,0xbd8668]
const soles=[0xadacab,0x292c30,0x939090,0xd4cfc5]
const outer=[0x1f2c38,0x372b26,0x242126,0x312f35]
const tones=[0xd59436,0x5f8189,0x994445,0xcdbe97]
const templates=new Map()

// For distant platforms, retain the silhouette while merging facial details,
// stitching and other features smaller than a pixel. Both index ranges refer
// to the same posed vertices, so switching detail does not allocate new meshes.
export function distantIndices(position,index,sections=null) {
  const cells=new Map(),vertices=new Uint16Array(position.length/3),result=[]
  const cell=v=>Math.round(v/.064)
  let joint=0
  for(let i=0;i<position.length;i+=3){
    if(sections&&i===sections[joint].end){cells.clear();joint++}
    const key=cell(position[i])*4096+cell(position[i+1])*64+cell(position[i+2])
    if(!cells.has(key))cells.set(key,i/3)
    vertices[i/3]=cells.get(key)
  }
  for(let i=0;i<index.length;i+=3){
    const a=vertices[index[i]],b=vertices[index[i+1]],c=vertices[index[i+2]]
    if(a!==b&&b!==c&&a!==c)result.push(a,b,c)
  }
  return new Uint16Array(result)
}

// Each set of contours describes an asymmetric cross-section through a body part.
function contours(b,rows,color,sides=10) {
  const rings=rows.map(([y,x,z,depth,width,tilt=0])=>{
    const row=[]
    for(let i=0;i<sides;i++){
      const a=i*Math.PI*2/sides, u=Math.cos(a),v=Math.sin(a)
      row.push([x+depth*u,y+tilt*u,z+width*v])
    }
    return row
  })
  b.loft(rings,color)
  b.fan([...rings[0]].reverse(),color)
  b.fan(rings.at(-1),color)
}

function suitcase(b,accent,x=-.076) {
  const shell=tint(accent,.72)
  // Two telescopic rails, handle, corner protection, seam and four casters.
  const z=.354
  for(const d of [-1,1]) {
    b.bar([x+d*.069,.572,z],[x+d*.069,.823,z],.011,0xb4bdc8,S.steel,5)
    for(const k of [-1,1]){
      b.bar([x+d*.151,.034,z+k*.099],[x+d*.151,.034,z+k*.076],.032,0x15191e,S.rubber,8)
      b.box(x+d*.151,.074,z+k*.088,.046,.066,.028,0x282e33)
    }
  }
  b.bar([x-.087,.826,z],[x+.087,.826,z],.019,0x252730,S.rubber,7)
  b.box(x,.332,z,.369,.517,.212,shell)
  b.box(x,.332,z,.336,.553,.211,shell)
  b.box(x,.332,z,.373,.526,.014,0x2a2a33,S.rubber)
  b.box(x,.601,z,.208,.021,.077,0x303038,S.rubber)
  for(const d of [-1,1]){
    for(let i=-2;i<=2;i++)b.bar([x+i*.061,.122,z+d*.103],[x+i*.061,.546,z+d*.103],.009,accent,S.paint,5)
    b.box(x+d*.186,.314,z,.005,.35,.094,0x30353b,S.rubber)
  }
  b.box(x-.188,.433,z,.007,.054,.083,0xdbcdb1)
}

// The KVV office uses the same raised hands as phone users, without the
// handset mesh. Rows beside the ride camera have a separate close-up LOD.
const reading=[2,3,7,9]
const checkingPhone=(k,pose)=>pose==='phone'||(pose==='sitting'&&reading.includes(k))
export function passenger(k,pose,near=false,seat=.404) {
  const id=k+'-'+pose+(near?'-detail':'')+(pose==='sitting'?seat:'')
  if(templates.has(id))return templates.get(id)
  const b=new Batch(),sections=[]
  const female=(k%4===1||k%4===2),coat=coats[k%coats.length],pants=trousers[(k*3+2)%trousers.length]
  const shoes=outer[k%4],sole=soles[k%4],complexion=skin[(k*5+2)%6],hairColor=hair[(k*3+1)%7]
  const accent=tones[(k+1)%4],seam=tint(coat,.6)
  const rolling=pose==='rolling'
  const seated=pose==='sitting',phone=checkingPhone(k,pose), walking=pose==='walking'||rolling
  const longCoat=!walking&&!seated&&(female||k%7===0),jacket=k%3!==0
  const luggage=rolling||(pose==='idle'&&k%6===2)
  const w=(female?.85:1)+(k%3)*.035
  const end=(part,side=0)=>sections.push({part,side,end:b.p.length})
  const base=seated?.822-seat:0
  const feet=legs(b,{w,k,seated,walking,longCoat,pants,shoes,sole,near,base},end)
  if(luggage){
    if(rolling)suitcase(b,[0xd98b31,0xb64d47,0x353a47,0x568583,0x8791a6][k%5],.15)
    else suitcase(b,k===8?0xc27a3c:0x566785)
    end('luggage')
  }
  const upper=b.p.length
  const lean=seated?(phone?.168:.086+.044*Math.cos(k)):phone?.081:walking?.03:.014*Math.cos(k)
  const sway=walking||seated?0:.048*Math.sin(k*1.72+.1)

  coatMesh(b,{k,w,coat,accent,seam,complexion,jacket,longCoat,seated,near})
  if(!seated && (k%3===0 || k%4===2)) {
    const pack=tint(outer[(k+2)%4],1.27)
    contours(b,[[.934,.177,0,.071,.128],[.961,.186,0,.101,.148],[1.191,.191,0,.109,.161],[1.327,.17,0,.082,.121],[1.389,.151,0,.053,.073]],pack,9)
    b.box(.28,1.083,0,.054,.148,.182,tint(pack,.87))
    b.box(.312,1.13,0,.006,.014,.17,accent)
    for(const s of [-1,1]){
      const path=[[.155,1.301,.127],[.097,1.381,.119],[.019,1.407,.128],[-.051,1.404,.122],
        [-.099,1.367,.115],[-.136,1.292,.11],[-.102,1.189,.127],[-.069,1.127,.152],
        [.016,1.077,.177],[.139,1.041,.121]]
      sweep(b,path.map(([x,y,z])=>[x,y,s*w*z,.027,.009]),pack,6)
      b.box(-.11,1.195,s*w*.124,.016,.028,.049,tint(pack,1.53))
    }
  }
  end('body')
  passengerFace(b,k,female,complexion,hairColor,accent,phone,near)
  end('head')
  for(const s of [-1,1]){
    const z=s*.178*w
    const handle=luggage&&s===1
    const grip=pose==='idle'&&s===1&&!handle&&(k%3===0||k%4===2)
    const pocket=pose==='idle'&&s===-1&&k%3!==0
    sleeves(b,{k,s,z,grip,lean,seated,phone,pocket,handle,rolling,coat,seam,complexion,near})
    end('arm',s)
  }
  if(phone) {
    device(b,near)
    end('body')
  }
  // Tilt the whole upper body about the pelvis. Hands, face and device
  // follow one another. A waiting passenger normally loads just one hip.
  const c=Math.cos(lean),s=Math.sin(lean)
  for(let i=upper;i<b.p.length;i+=3){
    const x=b.p[i],h=b.p[i+1]-.91
    b.p[i]=x*c-h*s
    b.p[i+1]=.91+x*s+h*c
    b.p[i+2]+=Math.max(0,Math.min(1,(h+.12)*1.59))*sway
  }
  const model=b.mesh(null,new T.Group()).geometry
  const data={sections,upper,base,feet,neck:[-.605*s-.018,sway],position:model.attributes.position.array,normal:model.attributes.normal.array,
    tone:model.attributes.tone.array,index:model.index.array,pose,k}
  templates.set(id,data)
  return data
}

export function writePose(person,attributes,x,z,yaw,pace=0,stride=0,time=null) {
  const {model,offset,scale,contact}=person
  const p=model.position,n=model.normal,out=attributes.position.array,norm=attributes.normal.array
  const seated=model.pose==='sitting'
  const rolling=model.pose==='rolling'
  const waiting=time!==null
  const phaseOffset=z*1.05+model.k
  const breath=waiting?.004*Math.sin(1.94*time+phaseOffset):0
  const phone=checkingPhone(model.k,model.pose)
  const glance=waiting?smooth((Math.sin(time*.74+phaseOffset)+.08)*2.2):0
  let floor=person.floor??.375
  if(person.layout) {
    const p=person.layout.project?.(x,z,yaw)
    if(p)floor+=p.y
    if(person.action){
      // On a low curb the step down is visible. Move the hips over the
      // threshold progressively instead of dropping a whole step at once.
      const gap=(person.layout.floor??.43)+(p?.rise??0)-floor
      const approach=x-1.38-(person.action.door?.x||0)
      const progress=smooth(.5-approach/.49)
      if(stride||person.steps)boardingSteps(person,pace,stride,yaw,approach,gap,progress)
      floor+=gap*progress+(person.layout.stairs??0)*smooth((1.12-x+(person.action.door?.x||0))/.36)
    }
    if(p){x=p.x;z=p.z;yaw=p.yaw}
  }
  const base=floor-(model.base||0)*scale
  let sole=Infinity
  let start=0
  for(const {part,side,end} of model.sections){
    if(waiting&&end<=model.upper){start=end;continue}
    // Rotate around hip, knee and shoe pivots. A planted foot remains flat.
    const phase=pace+(side<0?Math.PI:0)
    const leg=person.steps?.[side<0?0:1]
    const hip=leg?leg.hip:-.35*Math.cos(phase)*stride
    const knee=leg?leg.knee:Math.max(0,-Math.sin(phase))*.52*stride
    const gesture=waiting&&person.talking&&side===-1
      ?-.31*smooth((Math.sin(time*1.41+phaseOffset)-.17)*1.44):0
    const arm=rolling&&side===1?0:.32*Math.cos(phase)*stride+gesture
    let angle=0,tx=0,ty=0
    if(!seated&&(part==='thigh'||part==='shin'||part==='shoe')) {
      angle=hip
      tx=Math.sin(hip)*.91
      ty=(1-Math.cos(hip))*.91
      if(part!=='thigh'){
        const a=hip+knee
        tx+=(Math.cos(hip)-Math.cos(a))*(-.036)-(Math.sin(hip)-Math.sin(a))*.479
        ty+=(Math.sin(hip)-Math.sin(a))*(-.036)+(Math.cos(hip)-Math.cos(a))*.479
        angle=a
        if(part==='shoe') {
          tx-=Math.sin(a)*.1
          ty+=(Math.cos(a)-1)*.1
          angle=0
          sole=Math.min(sole,ty-(leg?.rise??0))
        }
      }
    } else if(part==='luggage'&&rolling){
      // The four castors roll on the pavement, independently of hip motion.
      ty=sole
    } else if(part==='arm'){
      angle=arm
      tx=Math.sin(arm)*1.37
      ty=(1-Math.cos(arm))*1.37
      if(rolling&&side===1)ty+=sole*.69
    }
    let turn=yaw
    if(person.path&&part==='head'){
      const step=Math.sin(pace)
      turn+=.043*step+.159*Math.sin(pace*.11+model.k)
    }
    if(waiting){
      ty+=breath
      if(part==='head'){
        const pitch=phone?-.29*glance:.041*Math.sin(time*1.15+phaseOffset)
        const look=phone?.22*glance:.28*Math.sin(time*.79+phaseOffset)
        turn+=look
        angle+=pitch
        tx+=Math.sin(pitch)*1.51
        ty+=(1-Math.cos(pitch))*1.51
      }
    }
    const c=Math.cos(angle),s=Math.sin(angle),cos=Math.cos(turn),sin=Math.sin(turn)
    let ox=x,oz=z
    if(part==='head'&&model.neck&&turn!==yaw){
      // Turn around the actual neck, also when leaning forward to read.
      const u=model.neck[0],v=model.neck[1]
      const dc=Math.cos(yaw)-cos,ds=Math.sin(yaw)-sin
      ox+=scale*(u*dc+v*ds)
      oz+=scale*(v*dc-u*ds)
      ty-=s*u
    }
    if(contact&&part==='shoe'){
      const foot=model.feet[side<0?0:1],slot=side<0?0:4
      contact[slot]=x+((foot.x+tx)*cos+foot.z*sin)*scale
      contact[slot+1]=z+(foot.z*cos-(foot.x+tx)*sin)*scale
      contact[slot+2]=yaw+foot.angle
      contact[slot+3]=ty-(leg?.rise??0)
    }
    for(let i=start;i<end;i+=3){
      const u=c*p[i]-s*p[i+1]+tx,d=p[i+2],idx=offset+i
      const a=c*n[i]-s*n[i+1],b=n[i+2]
      out[idx]=ox+(u*cos+d*sin)*scale
      out[idx+1]=base+(s*p[i]+c*p[i+1]+ty)*scale
      out[idx+2]=oz+(d*cos-u*sin)*scale
      norm[idx]=a*cos+b*sin
      norm[idx+1]=s*n[i]+c*n[i+1]
      norm[idx+2]=b*cos-a*sin
    }
    start=end
  }
  // Place the lower sole exactly on the ground during the whole step.
  if(stride>0&&!seated)for(let i=offset+1;i<offset+model.position.length;i+=3)out[i]-=sole*scale
}


// Copy a seated template directly into a vehicle's existing carriage batch.
export function seatedRider(batch,x,z,yaw,index) {
  // The first bank of seats is next to the ride camera. Keep distant
  // carriage occupants on the less expensive platform mesh.
  const model=passenger(index%12,'sitting',index<3)
  const positions=new Float32Array(model.position.length)
  const attrs={position:{array:positions},normal:{array:new Float32Array(positions.length)}}
  writePose({model,offset:0,scale:1,floor:.43},attrs,0,0,0)
  const base=batch.p.length/3,c=Math.cos(yaw),s=Math.sin(yaw)
  // Narrow carriage seats bring the elbows in. Shift slightly towards
  // the aisle and forward to clear the window liner and cushion back.
  for(let i=0;i<positions.length;i+=3){
    const u=positions[i]-.054,v=positions[i+2]*.915
    batch.p.push(x-.021*Math.sign(x)+u*c+v*s,positions[i+1],z+v*c-u*s)
  }
  for(const component of model.tone)batch.attr.push(component)
  for(const i of model.index)batch.idx.push(i+base)
}

// Pack poses into one geometry and update only the moving vertex ranges. This
// keeps draw calls and GC cost independent of the number of people on a platform.
export function plannedDoorPositions(track,stop,doorOffsets){
  const target=stopTarget(track,stop)
  return doorOffsets(track,target).map(door=>stop.pos-target+door.z)
}

// Metres anyone walks along the platform to a door if the tram halts away from
// its board. Doors are 6 to 13 m apart, so one is nearly always within reach.
const doorWalk=7.5

// The path to the door as a list of [forward, metres walked], from the
// waiting place at forward=1 to the interior at forward=0.
function walkway(at){
  const rows=[[1,0]]
  let last=at(1)
  for(let i=1;i<=40;i++){
    const p=at(1-i/40)
    rows.push([1-i/40,rows[i-1][1]+Math.hypot(p.x-last.x,p.z-last.z)])
    last=p
  }
  return rows
}

export const crowd=(...args)=>complete(crowdSteps(...args))

export function* crowdSteps(root,mat,stop,doorCenters,benchSpots,layout={}) {
  const street=!!layout.bounds
  const seed=street?[...stop.id].reduce((s,c)=>(s*37+c.charCodeAt(0))%1000003,379):(stop.index+43)*637
  const rand=random(seed),people=[]
  const doorPositions=layout.doorPositions||doorCenters
  let vertices=0,indices=0,distant=0,patches=0
  function add(x,z,yaw,k,pose,action){
    if(street){
      // Avoid identical faces and clothing on the two sides of the same view.
      const start=(k+seed)%12
      let best=-1
      for(let j=0;j<12;j++){
        const index=(start+j*5)%12
        let nearest=36
        for(const p of people)if(p.model.k===index)nearest=Math.min(nearest,Math.abs(z-p.z))
        if(nearest>best){best=nearest;k=index}
        if(best>=36)break
      }
    }
    // Steel DB shell at its centre, slatted tram bench, cantilevered
    // stone tunnel bench. Heights are relative to the local platform.
    const seat=layout.shadowRise?.446:stop.surface?.4885:.4935
    const model=passenger(k%12,pose,false,seat)
    model.distant??=distantIndices(model.position,model.index)
    const scale=pose==='sitting'?1:.913+rand()*.133
    const pad=pose==='sitting'&&!layout.shadowRise
    const luggage=model.sections.some(section=>section.part==='luggage')
    people.push({model,x,z,yaw,action,scale,offset:vertices*3,layout,
      contact:new Float32Array(8),pad,luggage,patch:patches})
    patches+=pad||luggage?4:3
    vertices+=model.position.length/3
    indices+=model.index.length
    distant+=model.distant.length
  }
  let radius=Math.max(57,doorCenters.at(-1)||0)
  for(const dir of layout.exitOnly?[]:layout.single?[1]:[-1,1]){
    const at=x=>layout.at?layout.at(x,dir):dir===1?x:-3.75-x
    const forward=dir===1?0:Math.PI
    const bounds=layout.bounds?.(dir)
    const steps=[0,.62,-.62,1.24,-1.24,1.86,-1.86]
    const atDoor=z=>dir===1&&doorPositions.some(v=>Math.abs(v-z)<1.9)
    function stand(x,z,yaw,k,pose){
      if(!bounds){
        const delta=layout.keepDoorsClear?steps.find(d=>!atDoor(z+d)):0
        if(delta!==undefined)add(at(x),z+delta,yaw,k,pose)
        return
      }
      const lateral=at(x)
      const depth=bounds.outer-(dir===1?lateral:bounds.at(lateral))
      for(const delta of steps){
        const q=z+delta
        if(q<bounds.minZ+1.47||q>bounds.maxZ-1.47||!bounds.clear(q,.34))continue
        if(bounds.obstacles.some(([v,r,d])=>Math.abs(v-q)<r+.45&&depth<d+.31))continue
        if(atDoor(q))continue
        return add(lateral,q,yaw,k,pose)
      }
    }
    if(bounds)radius=Math.max(radius,Math.abs(bounds.minZ-12)+7,Math.abs(bounds.maxZ-12)+7)
    const start=bounds?bounds.minZ+2:-36
    const count=bounds?Math.max(1,Math.floor((bounds.maxZ-start-1)/8)):12
    for(let j=0;j<count;j++){
      const z=start+j*8.15+rand()*2.57
      if(z<layout.minZ||z>layout.maxZ)continue
      if(bounds&&(bounds.access.some(p=>Math.abs(p-z)<1.26)||bounds.columns.some(p=>Math.abs(p-z)<.7)))continue
      if(!stop.surface && ((z>=-30&&z<-15)||(z>=34&&z<48)))continue
      if(dir===1&&(z>-16&&z<35))continue
      const turn=rand()-.5
      stand(2.63+rand()*.96,z,forward+turn*1.6,(j*5+stop.index+(dir+1)*2)%12,j%3===0?'phone':'idle')
      yield
    }
    if(dir===1) {
      // A clear path for the outside camera on the front half of platform 1.
      for(const [x,z,yaw,model,pose] of [[3.21,6.12,.34,3,'phone'],[3.32,22.07,-.32,8,'idle'],[3.39,29.52,.68,1,'idle']]){
        const shift=street?(rand()-.5)*2.78:0
        const turn=street?(rand()-.5)*.8:0
        stand(x,z+shift,yaw+turn,(stop.index+model)%12,pose)
        yield
      }
    }
  }
  for(const {x,z,dir} of layout.exitOnly?[]:benchSpots) {
    if(dir===1 && z>-14 && z<4)continue
    if(rand()>.51 && !(stop.surface && Math.abs(z)<10))continue
    const offset=street&&!stop.surface?.23:.55
    add(x,z+offset*(rand()>.5?1:-1),dir===1?0:Math.PI,Math.floor(rand()*12),'sitting')
    yield
  }
  // Keep the doorway walking lane in front of bins, glazing and benches.
  // Re-evaluate the lateral room after the actual stop offset becomes known.
  const approachX=(x,z)=>{
    const p=layout.bounds?.(1)
    if(!p)return x
    if(p.reach)x=Math.min(x,p.reach(z))
    for(const [v,r,d] of p.obstacles)if(Math.abs(z-v)<r+.42&&d<p.width){
      x=Math.min(x,Math.max(p.edge+.46,p.outer-d-.35))
    }
    return x
  }
  for(const [i,center] of doorCenters.entries()){
    const distance=doorPositions[i]
    // One unit of a coupled consist has its own door layout.
    const doors=layout.unitDoors??(doorCenters.length%5===0?5:doorCenters.length%4===0?4:doorCenters.length)
    const n=(layout.doorIndices?.[i]??i)%doors
    if(doors===5&&(n===2||n===4))continue
    // The last door at Tivoli 2 stops beside the curved return track.
    // Keep boarding passengers clear of this flush rail crossing.
    const face=layout.bounds?.(1)??layout,reach=face.boarding||face
    if(distance-.62<reach.minZ||distance+.62>reach.maxZ)continue
    if(stop.id==='k84'&&!face.clear(distance,.8))continue
    const exiting=layout.exitOnly||n===0||n===(doors===4?2:3)
    const x=exiting?-.35:2.79+rand()*.53
    const z=distance+(exiting?0:1.04)
    add(exiting?x:approachX(layout.at?.(x,1)??x,z),z,exiting?Math.PI:-.46,(i*5+7+stop.index)%12,'walking',{distance,center,exiting,delay:rand()*.38,index:i})
    yield
  }
  const geometry=new T.BufferGeometry()
  const index=new (vertices>65535?Uint32Array:Uint16Array)(indices+distant)
  const colors=new Float32Array(4*vertices)
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*vertices),3).setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(3*vertices),3).setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('tone',new T.BufferAttribute(colors,4))
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:mat.shadow,transparent:true,opacity:.75,depthWrite:false}),patches)
  // Contact patches share the old shadow batch and texture. The tight
  // shadows follow the planted soles, down to each individual footfall.
  const tx=new T.Object3D()
  function shadow(i,x,z){
    const p=layout.project?.(x,z,0)
    const {contact:f,model,pad,luggage,patch,scale}=people[i]
    const ox=p?.x??x,oz=p?.z??z,dir=p?.yaw??0
    const grade=Math.tan(p?.pitch||0)
    const dx=p?.platform&&layout.shadowRise?layout.shadowRise(p,1,0):-Math.sin(dir)*grade
    const dz=p?.platform&&layout.shadowRise?layout.shadowRise(p,0,1):-Math.cos(dir)*grade
    const show=x<1.4&&x>-1.4?0:scale
    const floor=.375+(p?.y??0)
    function stamp(slot,cx,cz,angle,w,d,rise){
      const y=floor+rise+dx*(cx-ox)+dz*(cz-oz)
      tx.position.set(cx,y,cz)
      tx.rotation.set(-Math.PI/2,angle,0,'YXZ')
      tx.scale.set(w*show,d*show,1)
      tx.updateMatrix()
      const m=tx.matrix.elements
      m[1]=dx*m[0]+dz*m[2]
      m[5]=dx*m[4]+dz*m[6]
      shadows.setMatrixAt(patch+slot,tx.matrix)
    }
    const cx=(f[0]+f[4])*.5,cz=(f[1]+f[5])*.5
    stamp(0,cx,cz,0,1.08,1.13,.011)
    for(let j=0;j<2;j++){
      const n=j*4,lift=Math.max(0,f[n+3]-Math.min(f[3],f[7]))*scale
      const strength=1-smooth(lift/.108)
      stamp(1+j,f[n],f[n+1],f[n+2],.448*strength,.222*strength,.008)
    }
    const a=f[2]-model.feet[0].angle
    if(pad)stamp(3,ox-.056*Math.cos(a),oz+.056*Math.sin(a),a,.49,.59,.825-model.base)
    else if(luggage){
      const c=Math.cos(a),s=Math.sin(a)
      stamp(3,ox+scale*(s*.354-c*.076),oz+scale*(c*.354+s*.076),a,.58,.366,.01)
    }
  }
  function conceal(person){
    const y=geometry.attributes.position.array
    for(let i=person.offset+1;i<person.offset+person.model.position.length;i+=3)y[i]=-4
  }
  let ptr=0,low=indices
  for(const [i,person] of people.entries()){
    const {x,z,yaw,offset,model}=person
    colors.set(model.tone,4*offset/3)
    for(let j=0;j<model.index.length;j++)index[ptr++]=model.index[j]+offset/3
    for(let j=0;j<model.distant.length;j++)index[low++]=model.distant[j]+offset/3
    writePose(person,geometry.attributes,x,z,yaw)
    if(person.action?.exiting)conceal(person)
    shadow(i,x,z)
    if(i%4===3)yield
  }
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.setDrawRange(0,indices)
  const mesh=new T.Mesh(geometry,mat.main)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(-1.875,1,12),radius)
  root.add(mesh,shadows)
  let started=false,elapsed=0,alignment=0,idleFrame=-1
  const {position,normal}=geometry.attributes
  function updateRange(person,first=0){
    for(const attr of [position,normal]){
      // When the platform is behind the camera the renderer may skip uploads.
      // Bound the pending range list even if the player waits there for hours.
      if(attr.updateRanges.length>=people.length*2){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,attr.array.length)
      }else attr.addUpdateRange(person.offset+first,person.model.position.length-first)
      attr.needsUpdate=true
    }
  }
  return sim=>{
    const distance=stop.pos-sim.s
    const separation=Math.abs(distance-12)
    mesh.visible=shadows.visible=separation<165
    if(separation>80)geometry.setDrawRange(indices,distant)
    else geometry.setDrawRange(0,indices)
    const frame=Math.floor(sim.time*15)
    if(frame!==idleFrame&&separation<76){
      idleFrame=frame
      for(const p of people){
        if((p.action&&(p.action.exiting||started))||Math.abs(distance-p.z)>19)continue
        writePose(p,geometry.attributes,p.x,p.z,p.yaw,0,0,sim.time)
        updateRange(p,p.model.upper)
      }
    }
    const atStop=atPlatform(stop,sim.s,sim.free,sim.track)
    if(Math.abs(distance)>18&&!atStop)return
    if(!started&&sim.doors>0&&sim.dwell>0&&(sim.doorMode==='opening'||sim.doorMode==='open')&&atStop) {
      started=true;alignment=distance;elapsed=0
      // The centre of a rigid carriage is a chord of the curved track.
      // Capture the real sill positions once, after the train has stopped.
      const doors=layout.doorOffsets?.(sim.track,sim.s)
      const open=j=>!doors?.[j]?.blocked&&(layout.filteredDoors||sim.doorMask==null||!!(sim.doorMask&(1<<j)))
      for(const p of people)if(p.action){
        const a=p.action,offset=j=>alignment+(doors?.[j]?.z??doorCenters[j])-a.distance
        a.entry=a.index;a.walk=null
        if(!a.exiting){
          let best=doorWalk
          a.entry=-1
          for(const j of doorCenters.keys())if(open(j)&&Math.abs(offset(j))<best){best=Math.abs(offset(j));a.entry=j}
        }
        a.door=doors?.[a.entry]
      }
    }
    if(!started||elapsed>=dwell+doorDuration)return
    elapsed=sim.doorMode==='opening'?sim.doors*doorDuration:doorDuration+(sim.doorMode==='open'?Math.max(0,dwell-sim.dwell):dwell)
    for(const [i,p] of people.entries()){
      if(!p.action)continue
      const {distance:d,exiting,delay,door,entry}=p.action,center=doorCenters[entry]
      if(entry<0)continue
      // Regional platforms pass a filtered list with its own blocked bits.
      if(door?.blocked||(!layout.filteredDoors&&sim.doorMask!=null&&!(sim.doorMask&(1<<entry))))continue
      const t=clamp((elapsed-doorDuration*.72-delay)/(dwell*.89),0,1)
      const u=t<.14?t*t/.2408:t>.86?1-(1-t)*(1-t)/.2408:(t-.07)/.86
      const end=exiting?approachX(layout.at?.(3.62,1)??3.62,alignment+(door?.z??d)-1.28):p.x
      const delta=alignment+(door?.z??center)-d
      // Complete the longitudinal correction on the platform. At the sill
      // the passenger must already be centred on the actual curved door.
      const sill=1.285+(door?.x||0)
      const at=forward=>{
        const approach=smooth(clamp((forward-.67)*3.2,0,1))
        const x=-.29+forward*(end+.29)+(door?.x||0)*(1-approach)
        const shift=exiting?delta:delta*smooth(clamp((end-x)/Math.max(.01,end-sill),0,1))
        return {x,z:d+shift+(exiting?-1.28:1.04)*approach}
      }
      let forward=exiting?u:1-u,walked=null
      if(!exiting&&Math.abs(delta)>.05){
        // Walk to the door at an even pace instead of drifting sideways.
        const rows=p.action.walk??=walkway(at)
        walked=u*rows.at(-1)[1]
        let i=1
        while(i<rows.length-1&&rows[i][1]<walked)i++
        const [a,from]=rows[i-1],[b,to]=rows[i]
        forward=a+(b-a)*clamp((walked-from)/Math.max(1e-6,to-from),0,1)
      }
      const tCurve=clamp((forward-.67)*3.2,0,1),approach=smooth(tCurve)
      const {x,z}=at(forward)
      const hide=(!exiting&&t>.986)||(exiting&&t<.015)
      // Face the tangent of the approach. At the sill the path runs
      // straight through the doorway. Parameterise each stride by metres
      // travelled, including the longer diagonal part beside the train.
      const derivative=19.2*tCurve*(1-tCurve)
      const lateral=end+.29,along=exiting?1.28:1.04
      let angle=Math.atan2(along*derivative,lateral-(door?.x||0)*derivative)
      if(walked!==null){
        const p=at(Math.max(0,forward-.01)),q=at(Math.min(1,forward+.01))
        angle=Math.atan2(q.z-p.z,q.x-p.x)
      }
      const yaw=exiting?Math.PI+angle:p.yaw-(p.yaw+angle)*smooth(u*8)
      const bend=lateral/3.2-(door?.x||0)
      const extra=Math.hypot(bend,along)-Math.abs(bend)
      const distance=walked??u*lateral+extra*(exiting?approach:1-approach)
      writePose(p,geometry.attributes,x,z,yaw,distance*Math.PI/(.568*p.scale),Math.min(1,t*12,(1-t)*12))
      if(hide)conceal(p)
      shadow(i,x,z)
      updateRange(p)
    }
    shadows.instanceMatrix.needsUpdate=true
  }
}

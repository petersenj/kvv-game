import * as T from 'three'
import { S } from '../../rendering/geometry.js'

// Side walls, roof and pantograph shared by the GT6-70D/N and GT8-70D/N.
// Proportions follow the side elevations of both types:
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt670dn-X800.gif
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt870dn-X800.gif
// Colours and fittings follow photos of cars 230 and 238 in the current livery.
export const yellow=0xffae08,red=0xb9141f
const black=0x080e15,rubber=0x0d1116,band=0x11171c
export const fairing=0x434d55
const side=1.285,cream=0xddd2ae,amber=0xff9200,steel=0x3a4247
// Top of the yellow cantrail. The anthracite roof fairing starts here.
export const cantrail=3.06
export const roofTop=len=>len<3.5?3.5:3.42
// The hood of the nose covers the first metres of the roof at both ends.
export const roofSpan=(car,start,end,len)=>[car===0?1.95:start,car===2?len-1.95:end]
const pillar=2.08

// The body panels reach into the joint and leave only a narrow gap between
// two sections. On the inside of a bend one panel slides behind the next.
export const jointReach=.265
export const shellSpan=(car,start,end)=>[car===0?start:start-jointReach,car===2?end:end+jointReach]
// Elevation and half-width of the outer panels. The skirt tucks in at the
// bottom and the cantrail rolls over towards the roof fairing.
const skirtRows=[[.20,1.252],[.225,1.281],[.27,1.297],[.35,1.302],[.65,1.302]]
const wallRows=[[.65,1.302],[.823,1.307],[1.113,1.309],[1.205,1.307]]
const cantrailRows=[[2.548,1.305],[2.637,1.31],[2.712,1.313],[2.94,1.306],[3.0,1.297],[3.036,1.279],[3.056,1.25],[3.062,1.222]]
export const gt70Panel=(b,d,rows,lo,hi,color,material=S.paint)=>
  b.loft([lo,hi].map(z=>rows.map(([y,w])=>[d*w,y,z])),color,material,false)
export const gt70Skirt=(b,d,lo,hi)=>gt70Panel(b,d,skirtRows,lo,hi,red)
export const gt70Wall=(b,d,lo,hi)=>gt70Panel(b,d,wallRows,lo,hi,yellow)
export const gt70Cantrail=(b,d,lo,hi)=>gt70Panel(b,d,cantrailRows,lo,hi,yellow)
export const gt70Band=(b,d,lo,hi)=>gt70Panel(b,d,[[1.19,1.305],[2.572,1.305]],lo,hi,band)
// Dark return along the free edge of the panels at a joint.
export function gt70JointEdge(b,d,car,start,end){
  for(const [z,dir] of [car===0?null:[start-jointReach,1],car===2?null:[end+jointReach,-1]].filter(Boolean)){
    const rim=[...skirtRows,...wallRows,[2.572,1.305],...cantrailRows]
    b.loft([rim.map(([y,w])=>[d*(w+.002),y,z]),rim.map(([y,w])=>[d*(w-.075),y,z+dir*.004])],rubber,S.rubber,false)
    b.loft([rim.map(([y,w])=>[d*(w+.003),y,z]),rim.map(([y,w])=>[d*(w+.003),y,z+dir*.014])],rubber,S.rubber,false)
  }
}
// Outline of a flush service flap.
function flap(b,d,w,z,y,l,h,color){
  for(const k of [-1,1]){
    b.box(d*w,y+k*h/2,z,.005,.006,l,color,S.body)
    b.box(d*w,y,z+k*l/2,.005,h,.006,color,S.body)
  }
}

// All signs of a section that share a texture form one mesh, so the refined
// model needs no more draw calls than a plain body.
// Each entry is [position, width, height, yaw, pitch].
export function signMesh(group,map,entries,alpha=false){
  if(!entries.length)return
  const p=[],uv=[],index=[],v=new T.Vector3(),turn=new T.Euler(0,0,0,'YXZ')
  for(const [at,w,h,yaw=0,pitch=0] of entries){
    const n=p.length/3
    turn.set(pitch,yaw,0)
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      v.set((x-.5)*w,(y-.5)*h,0).applyEuler(turn)
      p.push(v.x+at[0],v.y+at[1],v.z+at[2]);uv.push(x,y)
    }
    index.push(n,n+1,n+2,n,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  group.add(new T.Mesh(g,new T.MeshBasicMaterial({map,transparent:alpha,depthWrite:!alpha,side:T.DoubleSide})))
}

// The display sits above the windows. On the door side it is centred between
// the doors, on the closed side above the second window from the end.
export function gt70Display(car,len,d,openings){
  if(!openings.length)return null
  if(car===1)return len-1.18
  if(d>0)return (openings[0]+openings[1])/2
  return car===0?4.88:len-4.88
}

export function gt70Side(b,glass,signs,car,d,start,end,len,openings,windows,sidePane,windowWallSpans,doors){
  const x=d*side,mid=(start+end)/2,size=end-start
  const [from,to]=shellSpan(car,start,end)
  gt70Cantrail(b,d,from,to)
  gt70JointEdge(b,d,car,start,end)
  b.box(d*1.309,2.578,(from+to)/2,.012,.014,to-from,0x1b2328,S.steel)
  // Butt joints between the cantrail sheets.
  const sheets=Math.max(1,Math.round(size/2.6))
  for(let i=1;i<sheets;i++)
    gt70Panel(b,d,cantrailRows.map(([y,w])=>[y,w+.0015]),start+size*i/sheets,start+size*i/sheets+.007,0x8a5f0b,S.body)
  b.box(d*1.262,2.597,mid,.089,.092,size,0x0b1115,S.rubber)
  for(const z of openings){
    b.box(d*1.262,.29,z,.03,.18,1.382,0x6a7579,S.steel)
    b.box(x-d*.1,.38,z,.142,.077,1.501,0x808689,S.steel)
    b.box(x*1.01-d*.1,.421,z,.061,.014,1.488,0xfab53a,S.light)
    b.box(x,2.628,z,.12,.064,1.48,black,S.rubber)
    for(const k of [-1,1]){
      b.loft([z+k*.691,z+k*.776].map(at=>[[d*1.302,.20,at],[d*1.302,.422,at]]),red,S.paint,false)
      b.box(x,1.504,z+k*.744,.076,2.173,.085,black,S.rubber)
      b.box(x-d*.071,1.527,z+k*.761,.063,2.161,.114,cream,S.cab)
    }
  }
  // Dark end frames behind the joints with the gaiters and the cab.
  for(const z of [start+.012,end-.012])b.box(d*1.236,1.61,z,.1,2.78,.024,rubber,S.rubber)
  const spans=[start,...openings.flatMap(z=>[z-.776,z+.776]),end]
  for(let k=0;k<spans.length;k+=2){
    const lo=spans[k],hi=spans[k+1],w=hi-lo,cz=(lo+hi)/2
    const near=k?lo:from,far=k===spans.length-2?to:hi
    gt70Skirt(b,d,near,far)
    gt70Wall(b,d,near,far)
    b.box(d*1.3025,.65,(near+far)/2,.004,.005,far-near,0x5d1010,S.body)
    b.box(d*1.309,1.196,(near+far)/2,.012,.014,far-near,0x1b2328,S.steel)
    b.box(d*1.176,.779,cz,.048,.789,w,cream,S.cab)
    b.box(d*1.262,1.176,cz,.07,.07,w,0x15191c,S.rubber)
    b.box(x-d*.031,1.18,cz,.086,.02,w,0xb9b08f,S.cab)
    const panes=windows.filter(([a,c])=>a>=lo-.001&&c<=hi+.001)
    // The glazing and the posts form one flush dark band.
    for(const [a,c] of windowWallSpans(near,far,panes))gt70Band(b,d,a,c)
    for(const [a,c] of windowWallSpans(lo,hi,panes)){
      b.box(x-d*.071,1.887,(a+c)/2,.1,1.36,c-a,black,S.rubber)
      b.box(d*1.155,1.887,(a+c)/2,.012,1.36,c-a,cream,S.cab)
    }
    for(const [j,[a,c,cab]] of panes.entries()){
      const w=c-a,z=(a+c)/2
      sidePane(b,glass,d*1.309,1.877,z,w,1.364,d,.063,cab?S.window:S.glass)
      if(!cab&&hopper(car,len,d,a,c,doors)){
        b.box(d*1.317,2.235,z,.018,.032,w-.065,rubber,S.rubber)
        b.box(d*1.328,2.249,z,.004,.004,w-.09,0x69747a,S.steel)
        b.box(d*1.21,2.235,z,.022,.036,w-.065,rubber,S.rubber)
      }
      // Panel joints below the window pillars.
      if(j>0){
        b.box(d*1.307,.91,a,.005,.5,.007,0x8a5f0b,S.body)
        b.box(d*1.3,.46,a,.007,.37,.008,0x4d1212,S.body)
      }
    }
    // Service flaps with their latches, and jacking points in the skirt.
    const cabDoor=car===0&&d>0&&!k
    if(w>2&&k!==spans.length-2&&!cabDoor){
      flap(b,d,1.308,lo+.62,.93,.2,.17,0x8a5f0b)
      b.box(d*1.31,.93,lo+.68,.006,.05,.018,0x2c2f2f,S.steel)
    }
    if(w>1.4)for(const z of [cabDoor?lo+1.25:lo+.32,hi-.32]){
      flap(b,d,1.3025,z,.45,.3,.24,0x540f12)
      for(const e of [-1,1])b.bar([d*1.3,.54,z+e*.11],[d*1.306,.54,z+e*.11],.011,0x20262a,S.steel,8)
    }
  }
  if(car!==1){
    // Turn signal on the dark pillar next to the cab or the rear saloon,
    // and the car number on the skirt above the powered bogie.
    const at=z=>car===0?z:len-z
    indicator(b,d,at(pillar))
    signs.numbers.push([[d*1.318,.47,at(3.05)],.29,.13,d*Math.PI/2])
    if(car===0&&d>0)driverDoor(b,d)
  }else if(!openings.length&&size<3.5){
    indicator(b,d,2.75)
  }
  const display=gt70Display(car,len,d,doors)
  if(display!==null){
    b.box(d*1.312,2.806,display,.044,.3,1.5,0x0c1116,S.rubber)
    signs.displays.push([[d*1.338,2.806,display],1.42,.244,d*Math.PI/2])
  }
}

// Twin-lobed repeater on the dark post.
function indicator(b,d,z){
  b.box(d*1.312,2.27,z,.018,.19,.07,rubber,S.rubber)
  for(const k of [-1,1]){
    b.sphere(d*1.32,2.27+k*.043,z,.024,.04,.026,amber,S.light,10)
    b.box(d*1.324,2.27+k*.088,z,.016,.008,.055,0x20262a,S.rubber)
  }
}

// Opening top lights. The first and last large panes, the short sections and
// the wide pane between the doors are fixed.
function hopper(car,len,d,a,c,doors){
  if(car===1)return false
  const z=car===0?(a+c)/2:len-(a+c)/2
  if(z<4)return false
  return d<0||doors.every(door=>Math.abs((a+c)/2-door)>1.8)||c-a<1
}

// The driver boards through a narrow door next to the windscreen, on the
// right-hand side only.
function driverDoor(b,d){
  for(const z of [1.19,1.87])b.box(d*1.312,.79,z,.012,.75,.014,0x1c1d18,S.rubber)
  b.box(d*1.312,.42,1.53,.012,.012,.68,0x1c1d18,S.rubber)
  b.box(d*1.322,1.89,1.46,.02,.03,.76,rubber,S.rubber)
  b.box(d*1.314,1.02,1.75,.016,.05,.13,0x20272b,S.rubber)
  b.box(d*1.306,.33,1.53,.014,.07,.24,0x14191c,S.rubber)
  b.bar([d*1.345,.80,1.97],[d*1.345,1.62,1.97],.014,0x20262a,S.steel,6)
  for(const y of [.80,1.62])b.bar([d*1.3,y,1.97],[d*1.345,y,1.97],.014,0x20262a,S.steel,6)
}

// Equipment cases, measured from the front of the front section and from
// the rear of the last section.
const frontCases=[[2.35,5.1,.25],[6.6,8.7,.2],[9.6,11.1,.14]]
const rearCases=[[2.4,5.0,.25],[6.8,8.7,.2],[9.5,10.3,.15]]

// Profile of the slanted roof fairing, from the cantrail to its upper lip.
export const fairingRows=(top,inner=1.03)=>[[3.074,1.216],[3.1,1.204],[top-.05,inner+.022],[top-.012,inner],[top,inner-.03]]
export function gt70Fairing(b,start,end,len){
  const top=roofTop(len)
  for(const d of [-1,1])gt70Panel(b,d,fairingRows(top),start,end,fairing)
  b.quad([-1,top,start],[-1,top,end],[1,top,end],[1,top,start],0x3a4349,S.steel)
  b.quad([-1.23,3.06,start],[-1.23,3.06,end],[1.23,3.06,end],[1.23,3.06,start],0x14191c,S.rubber)
}
export function gt70Roof(b,car,from,to,len,pantograph=false){
  const [near,far]=shellSpan(car,from,to),[start,end]=roofSpan(car,near,far,len)
  const mid=(start+end)/2,size=end-start,small=len<3.5
  const top=roofTop(len),rows=fairingRows(top)
  const slope=y=>{
    const i=Math.max(1,rows.findIndex(row=>row[0]>=y)),[a,u]=rows[i-1],[c,v]=rows[i]
    return u+(v-u)*(y-a)/(c-a)
  }
  gt70Fairing(b,start,end,len)
  for(const d of [-1,1]){
    // Joints between the removable panels, each held by two latches.
    const n=Math.max(1,Math.round(size/2.1))
    for(let i=0;i<n;i++){
      const z=start+size*i/n
      if(i)gt70Panel(b,d,rows.map(([y,w])=>[y,w+.003]),z-.006,z+.006,0x1d2428,S.rubber)
      for(const u of [.2,.8])b.box(d*(slope(3.13)+.002),3.13,z+size/n*u,.014,.03,.055,0x252d32,S.steel)
    }
    // Ventilation grille next to the articulation.
    if(car!==1){
      const z=car===0?end-1.3:start+1.3
      gt70Panel(b,d,[3.17,3.34].map(y=>[y,slope(y)+.004]),z-.48,z+.48,0x0f1417,S.rubber)
      for(let i=0;i<6;i++){
        const y=3.182+i*.029
        b.box(d*(slope(y)+.007),y,z,.014,.007,.93,0x5a6468,S.steel)
      }
    }
    // Raised lip, cable duct and lifting eyes along the edge of the roof.
    b.bar([d*.955,top+.022,start+.04],[d*.955,top+.022,end-.04],.014,0x20272b,S.rubber,6)
    if(!small)for(const z of [start+.35,end-.35]){
      b.bar([d*.9,top,z-.04],[d*.9,top+.05,z],.011,0x79848a,S.steel,6)
      b.bar([d*.9,top+.05,z],[d*.9,top,z+.04],.011,0x79848a,S.steel,6)
    }
  }
  b.box(0,2.95,(from+to)/2,2.42,.18,to-from,0xb9b4a4,S.cab)
  for(const z of [start+.004,end-.004])
    b.fan([[-1.216,3.05,z],...rows.map(([y,w])=>[-w,y,z]),...rows.map(([y,w])=>[w,y,z]).reverse(),[1.216,3.05,z]],0x20272b,S.rubber)
  const cases=car===0?frontCases:car===2?rearCases.map(([a,c,h])=>[len-c,len-a,h]):small?[]:[[.6,1.9,.16],[3.6,5.3,.2]]
  for(const [a,c,h] of cases)equipment(b,(a+c)/2,c-a,h,top)
  if(pantograph)singleArm(b,top)
}
// Louvred equipment case with a bevelled lid. The higher ones carry fans.
function equipment(b,z,l,h,y){
  const ring=(w,k,dy)=>[[-w,y+dy,z-k],[w,y+dy,z-k],[w,y+dy,z+k],[-w,y+dy,z+k]]
  b.box(0,y+h*.4,z,1.6,h*.8,l-.03,0x2c343a,S.steel)
  b.loft([ring(.82,l/2,h*.78),ring(.82,l/2,h*.86),ring(.76,l/2-.06,h)],0x3a444b,S.steel)
  b.fan(ring(.76,l/2-.06,h),0x465159,S.steel)
  const n=Math.max(3,Math.round(l/.11))
  for(const d of [-1,1]){
    for(let i=0;i<n;i++)b.box(d*.806,y+h*.4,z+(i+.5-n/2)*(l-.12)/n,.016,h*.66,.035,0x171d21,S.rubber)
    b.box(d*.81,y+.012,z,.03,.024,l,0x4f5a61,S.steel)
    b.box(d*.5,y+h+.006,z,.02,.012,l-.18,0x2c343a,S.steel)
  }
  if(h>.18&&l>1.6)for(const k of [-.25,.25]){
    b.bar([0,y+h,z+k*l],[0,y+h+.022,z+k*l],.24,0x1b2125,S.rubber,20)
    b.bar([0,y+h+.022,z+k*l],[0,y+h+.026,z+k*l],.075,0x59646b,S.steel,12)
    for(let i=0;i<4;i++){
      const t=i*Math.PI/4,u=.23*Math.cos(t),v=.23*Math.sin(t)
      b.bar([-u,y+h+.026,z+k*l-v],[u,y+h+.026,z+k*l+v],.005,0x7a858b,S.steel,4)
    }
  }
}

// Single-arm pantograph on the short second section, knee towards the cab.
export function singleArm(b,top,simple=false){
  const base=top+.13,dark=0x282e37,head=4.736,knee=[.72,4.13],foot=1.95,contact=2.2
  if(simple){
    b.box(0,base-.04,1.35,1,.06,2.1,steel,S.steel)
    b.bar([0,base,foot],[0,knee[1],knee[0]],.05,dark,S.steel,5)
    for(const d of [-1,1])b.bar([d*.12,knee[1],knee[0]],[d*.42,head,contact],.02,dark,S.steel,4)
    b.box(0,head,contact,1.56,.04,.24,0x262b30,S.steel)
    return
  }
  for(const d of [-1,1]){
    b.box(d*.5,base,1.35,.07,.06,2.2,steel,S.steel)
    for(const z of [.45,2.25]){
      b.bar([d*.5,top,z],[d*.5,base,z],.06,0x6d3b30,S.steel,8)
      b.bar([d*.5,top+.05,z],[d*.5,top+.075,z],.085,0x4a2d27,S.steel,8)
    }
    b.bar([d*.12,knee[1],knee[0]],[d*.42,head-.05,contact],.02,dark,S.steel,6)
    b.bar([d*.76,head,contact],[d*.93,head-.13,contact],.016,dark,S.steel,6)
  }
  for(const z of [.45,foot,2.4])b.box(0,base,z,1,.05,.07,steel,S.steel)
  b.bar([0,base+.03,foot],[0,knee[1],knee[0]],.05,dark,S.steel,8)
  b.bar([.13,base+.03,foot-.28],[.05,knee[1]-.05,knee[0]+.04],.014,dark,S.steel,6)
  b.bar([-.15,knee[1],knee[0]],[.15,knee[1],knee[0]],.045,0x545e68,S.steel,8)
  b.bar([-.42,head-.05,contact],[.42,head-.05,contact],.02,dark,S.steel,6)
  for(const k of [-.13,.13])b.box(0,head,contact+k,1.52,.028,.045,0x262b30,S.steel)
}

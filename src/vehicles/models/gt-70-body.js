import * as T from 'three'
import { S } from '../../rendering/geometry.js'

// Side walls, roof and pantograph shared by the GT6-70D/N and GT8-70D/N.
// Proportions follow the side elevations of both types:
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt670dn-X800.gif
// https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt870dn-X800.gif
// Colours and fittings follow photos of cars 230 and 238 in the current livery.
const yellow=0xffbd05,red=0xc21b24,black=0x080e15,rubber=0x0d1116
export const fairing=0x4b5357
const side=1.285,cream=0xddd2ae,amber=0xff9200,steel=0x3a4247
// Top of the yellow cantrail. The anthracite roof fairing starts here.
export const cantrail=3.06
export const roofTop=len=>len<3.5?3.5:3.42
// The hood of the nose covers the first metres of the roof at both ends.
export const roofSpan=(car,start,end,len)=>[car===0?1.95:start,car===2?len-1.95:end]
const pillar=2.08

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
  const rings=[[2.611,1.293],[2.637,1.31],[2.712,1.313],[2.98,1.304],[cantrail,side]]
  b.loft([start,end].map(z=>rings.map(([y,w])=>[d*w,y,z])),yellow,S.paint,false)
  b.box(d*1.262,2.597,mid,.089,.092,size,0x0b1115,S.rubber)
  for(const z of openings){
    b.box(d*1.262,.29,z,.03,.18,1.382,0x6a7579,S.steel)
    b.box(x-d*.1,.38,z,.142,.077,1.501,0x808689,S.steel)
    b.box(x*1.01-d*.1,.421,z,.061,.014,1.488,0xfab53a,S.light)
    b.box(x,2.628,z,.12,.064,1.48,black,S.rubber)
    for(const k of [-1,1]){
      b.loft([z+k*.691,z+k*.776].map(at=>[[d*1.301,.20,at],[d*1.301,.422,at]]),red,S.paint,false)
      b.box(x,1.504,z+k*.744,.076,2.173,.085,black,S.rubber)
      b.box(x-d*.071,1.527,z+k*.761,.063,2.161,.114,cream,S.cab)
    }
  }
  // Dark end frames behind the joints with the gaiters and the cab.
  for(const z of [start+.012,end-.012])b.box(d*1.236,1.61,z,.1,2.78,.024,rubber,S.rubber)
  const spans=[start,...openings.flatMap(z=>[z-.776,z+.776]),end]
  for(let k=0;k<spans.length;k+=2){
    const lo=spans[k],hi=spans[k+1],w=hi-lo,cz=(lo+hi)/2
    b.loft([lo,hi].map(z=>[[d*1.301,.20,z],[d*1.301,.65,z]]),red,S.paint,false)
    b.loft([lo,hi].map(z=>[[.65,1.301],[.823,1.307],[1.113,1.309],[1.168,1.306]]
      .map(([y,s])=>[s*d,y,z])),yellow,S.paint,false)
    b.box(d*1.176,.779,cz,.048,.789,w,cream,S.cab)
    b.box(x,1.176,cz,.07,.07,w,0x15191c,S.rubber)
    b.box(x-d*.031,1.18,cz,.086,.02,w,0xb9b08f,S.cab)
    const panes=windows.filter(([a,c])=>a>=lo-.001&&c<=hi+.001)
    for(const [a,c] of windowWallSpans(lo,hi,panes)){
      b.box(x-d*.071,1.887,(a+c)/2,.1,1.36,c-a,black,S.rubber)
      b.box(d*1.155,1.887,(a+c)/2,.012,1.36,c-a,cream,S.cab)
    }
    for(const [j,[a,c,cab]] of panes.entries()){
      const w=c-a,z=(a+c)/2
      sidePane(b,glass,d*1.309,1.877,z,w,1.364,d,.063,cab?S.window:S.glass)
      if(!cab&&hopper(car,len,d,a,c,doors)){
        b.box(d*1.32,2.17,z,.026,.036,w-.065,rubber,S.rubber)
        b.box(d*1.21,2.17,z,.022,.036,w-.065,rubber,S.rubber)
      }
      // Panel joints below the window pillars.
      if(j>0){
        b.box(d*1.31,.91,a,.011,.5,.008,0x866514,S.body)
        b.box(d*1.303,.42,a,.011,.42,.009,0x4d1818,S.body)
      }
    }
  }
  if(car!==1){
    // Turn signal on the dark pillar next to the cab or the rear saloon,
    // and the car number on the skirt above the powered bogie.
    const at=z=>car===0?z:len-z
    b.box(d*1.305,2.27,at(pillar),.03,.17,.075,rubber,S.rubber)
    b.box(d*1.323,2.27,at(pillar),.016,.14,.05,amber,S.light)
    signs.numbers.push([[d*1.318,.47,at(3.05)],.29,.13,d*Math.PI/2])
    if(car===0&&d>0)driverDoor(b,d)
  }else if(!openings.length&&size<3.5){
    b.box(d*1.305,2.27,2.75,.03,.17,.075,rubber,S.rubber)
    b.box(d*1.323,2.27,2.75,.016,.14,.05,amber,S.light)
  }
  const display=gt70Display(car,len,d,doors)
  if(display!==null){
    b.box(d*1.312,2.806,display,.044,.3,1.5,0x0c1116,S.rubber)
    signs.displays.push([[d*1.338,2.806,display],1.42,.244,d*Math.PI/2])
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
const frontCases=[[2.9,4.7,.17],[6.8,8.55,.15],[10.05,11.45,.1]]
const rearCases=[[2.95,4.8,.17],[6.95,8.7,.15],[9.5,10.15,.12]]

export function gt70Roof(b,car,from,to,len,pantograph=false){
  const [start,end]=roofSpan(car,from,to,len)
  const mid=(start+end)/2,size=end-start,small=len<3.5
  const top=roofTop(len),inner=small?1.05:1.1
  for(const d of [-1,1]){
    b.loft([start,end].map(z=>[[d*side,cantrail,z],[d*inner,top,z],[d*.99,top+.012,z]]),fairing,S.paint,false)
    b.box(d*1.279,cantrail+.004,mid,.022,.012,size,0x20272b,S.rubber)
    // Joints between the removable fairing panels.
    const n=Math.max(1,Math.round(size/2.1))
    for(let i=1;i<n;i++){
      const z=start+size*i/n
      b.loft([z-.006,z+.006].map(at=>[[d*(side+.003),cantrail+.01,at],[d*(inner+.003),top+.004,at]]),0x272e32,S.rubber,false)
    }
    // Ventilation grille next to the articulation.
    if(car!==1){
      const z=car===0?end-1.05:start+1.05
      const slope=(y,out)=>d*(side+(inner-side)*(y-cantrail)/(top-cantrail)+out)
      b.loft([z-.45,z+.45].map(at=>[[slope(3.16,.004),3.16,at],[slope(3.3,.004),3.3,at]]),0x14191c,S.rubber,false)
      for(let i=0;i<4;i++){
        const y=3.18+i*.033
        b.box(slope(y,.006),y,z,.012,.007,.88,0x5a6468,S.steel)
      }
    }
  }
  b.box(0,2.95,(from+to)/2,2.42,.18,to-from,0xb9b4a4,S.cab)
  b.box(0,top-.03,mid,1.99,.08,size,0x3c4449,S.steel)
  for(const z of [start+.02,end-.02])
    b.fan([[-side,cantrail-.06,z],[-side,cantrail,z],[-inner,top,z],[inner,top,z],[side,cantrail,z],[side,cantrail-.06,z]],0x30373b,S.steel)
  const cases=car===0?frontCases:car===2?rearCases.map(([a,c,h])=>[len-c,len-a,h]):small?[]:[[.6,1.9,.1],[3.6,5.3,.12]]
  for(const [a,c,h] of cases){
    const z=(a+c)/2,l=c-a,y=top+.01
    b.loft([[0,.82,l/2],[h*.72,.82,l/2],[h,.74,l/2-.07]].map(([dy,w,k])=>
      [[-w,y+dy,z-k],[w,y+dy,z-k],[w,y+dy,z+k],[-w,y+dy,z+k]]),0x353c41,S.steel)
    b.box(0,y+h,z,1.48,.012,l-.14,0x41494e,S.steel)
    for(let i=0;i<3;i++)for(const d of [-1,1])
      b.box(d*.824,y+.03+i*.03,z,.008,.012,l-.24,0x161b1e,S.rubber)
  }
  for(const d of [-1,1])b.bar([d*.92,top+.03,start+.1],[d*.92,top+.03,end-.1],.018,0x1b2125,S.rubber,6)
  if(pantograph)singleArm(b,top)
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

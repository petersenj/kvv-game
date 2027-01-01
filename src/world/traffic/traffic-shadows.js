import {PlaneGeometry,InstancedBufferAttribute} from 'three'
import {roadPoint} from './traffic-roads.js'
import {rueppurrerLift} from '../roads/rueppurrer-strasse.js'

// Each fore/aft sample is a multiple of the half length plus a fixed
// offset, and an extension for headlights or wet pavement. The extra rows
// collapse onto the ends of the contact shadow during a dry day.
const rows=[
  [-1,-.96,-15],[-1,-.96,-10.65],[-1,-.96,-7.34],[-1,-.96,-4.12],
  [-1,-.96,-1.76],[-1,-.96,0],[-.62,0,0],[0,0,0],
  [.62,0,0],[1,.96,0],[1,.96,1.55],[1,.96,3]
]

export const patchVertex=/* glsl */`
  attribute vec4 finish;
  attribute vec4 road0,road1,road2,road3,road4,road5;
  varying vec4 vSize;
  varying vec2 vGround;
  uniform float uNight,uRain;
  void main(){
    float lit=max(uNight,uRain*.62);
    vSize=finish;
    vGround=vec2(position.x*(finish.x*2.+1.8+lit*7.),position.y*finish.y+position.z+uv.x*lit);
    float i=uv.y;
    vec4 pair=i<2.?road0:i<4.?road1:i<6.?road2:i<8.?road3:i<10.?road4:road5;
    vec2 h=mod(i,2.)<.5?pair.xy:pair.zw;
    float y=h.x+h.y*vGround.x+.023;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(vGround.x,y,vGround.y,1.);
  }
`

export function pavementPatch(count){
  const geometry=new PlaneGeometry(1,1,2,rows.length-1)
  const {position,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const index=Math.floor(i/3),[a,b,c]=rows[index]
    position.setXYZ(i,position.getX(i),a,b)
    uv.setXY(i,c,index)
  }
  const profile=[]
  for(let i=0;i<rows.length/2;i++){
    const attr=new InstancedBufferAttribute(new Float32Array(count*4),4)
    geometry.setAttribute('road'+i,attr)
    profile.push(attr.array)
  }
  const point={}
  function place(index,car,lit){
    const {x,z,dx,dz,half,chassis,dist}=car
    let lastZ=NaN,h,bank
    for(let i=0;i<rows.length;i++){
      const row=rows[i],u=row[0]*half+row[1]+lit*row[2]
      if(u!==lastZ){
        h=chassis.slope*u
        bank=chassis.bank
        if(!car.lane?.shared&&(dist<95||lit&&dist<206)){
          const px=x-u*dx,pz=z-u*dz
          roadPoint(px,pz,dx,dz,point)
          const delta=point.height+rueppurrerLift(px,pz)-chassis.height
          if(Math.abs(delta-h)<.36+.2*Math.abs(u)){
            h=delta
            if(point.mapped&&Math.abs(point.bank)<.16)bank=point.bank
          }
        }
        lastZ=u
      }
      const values=profile[i>>1],k=4*index+2*(i&1)
      values[k]=h
      values[k+1]=bank
    }
  }
  return {geometry,place}
}

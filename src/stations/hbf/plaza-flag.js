import * as T from 'three'
import {Batch,S,tint} from '../../rendering/geometry.js'

// Beside the portico crossing, clear of the pedestrian paths and tram wires.
const x=-5.85,z=-14.3,top=8.5,height=2.1,width=3.45
const stripes=[0xe62227,0xff8421,0xffdc16,0x0da24a,0x1458d5,0x82249b].map(c=>tint(c,1.93))
const steps=24

export function plazaFlag(root,fixtures,material){
  const silver=0xbbbdbb
  fixtures.bar([x,.058,z],[x,.21,z],.209,0x616668,S.steel,12,.154)
  fixtures.bar([x,.21,z],[x,top+.15,z],.092,silver,S.steel,12,.046)
  fixtures.sphere(x,top+.21,z,.078,.078,.078,0xc3a563,S.steel)
  for(const y of [top,top-height])fixtures.bar([x,y-.025,z],[x,y+.025,z],.083,silver,S.steel)
  const cloth=new Batch()
  // Duplicate stripe boundaries for sharp colours. Their positions stay
  // coincident as each horizontal seam follows the same travelling wave.
  const rings=Array.from({length:steps+1},(_,i)=>[[width*i/steps,0,0],[width*i/steps,-height/6,0]])
  // Backlit woven cloth transmits sunlight. Retain the shared material
  // so shadows, night lighting and haze still apply to both sides.
  for(const colour of stripes)cloth.loft(rings,colour,S.matte,false)
  const flag=cloth.mesh(material,root)
  flag.name='CSD Karlsruhe · Regenbogenflagge'
  flag.rotation.y=-2.08
  flag.position.set(x,top,z)
  const g=flag.geometry,p=g.attributes.position
  g.boundingSphere=new T.Sphere(new T.Vector3(width/2,-height/2,0),2.65)
  p.setUsage(T.DynamicDrawUsage)
  const {normal,tone}=g.attributes
  normal.setUsage(T.DynamicDrawUsage)
  tone.setUsage(T.DynamicDrawUsage)
  let frame
  function wave(time){
    const tick=Math.floor(time*30)
    if(frame===tick)return
    frame=tick
    const gust=.5+.5*Math.sin(time*1.43+.4*Math.sin(time*.6))
    for(let j=0;j<=6;j++){
      const v=j/6
      let length=.076,previous=0,lastY=-height*v
      for(let i=0;i<=steps;i++){
        const u=i/steps,phase=8.2*u-5.3*time+v*.93
        const swell=u*(.21+.079*gust)*Math.sin(phase)+u*u*.058*Math.sin(phase*2.35-v*1.27)
        const y=-height*v-u*u*(.39-.23*gust+.09*Math.sin(phase+v))
        // Keep the length of the cloth constant as the wind folds the fly.
        if(i)length+=Math.sqrt(Math.max(0,(width/steps)**2-(swell-previous)**2-(y-lastY)**2))
        previous=swell;lastY=y
        const k=(j*(steps+1)+i)*2
        if(j<6)p.setXYZ(k,length,y,swell)
        if(j>0)p.setXYZ(k-2*(steps+1)+1,length,y,swell)
      }
    }
    p.needsUpdate=true
    g.computeVertexNormals()
    // Folds turning away from the backlight transmit less of it.
    for(let i=0;i<p.count;i++){
      const light=.78+.22*Math.abs(normal.getZ(i))-.24*Math.abs(normal.getX(i))
      const [red,green,blue]=stripes[Math.floor(i/(2*(steps+1)))]
      tone.setXYZ(i,red*light,green*light,blue*light)
    }
    tone.needsUpdate=true
  }
  wave(0)
  return wave
}

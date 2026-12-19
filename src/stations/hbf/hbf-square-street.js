import { S, tint } from '../../rendering/geometry.js'
import { face, iron, local, print } from './hbf-square-parts.js'

// Low granite bollards, including the curve into Bahnhofstraße and the
// breaks in the inner row for the two pedestrian crossings. OSM 16831456xx.
function bollards({b}){
  const one=(x,z)=>{
    b.box(x,.217,z,.31,.454,.31,0xa7a49f,S.concrete)
    b.box(x,.451,z,.297,.046,.297,0x575955)
    b.box(x,.548,z,.316,.145,.316,0xb3aea6,S.concrete)
    for(const s of [-1,1])for(const v of [-1,1])face(b,x+.088*s,.453,z+v*.16,.047,.049,0xedece3)
  }
  for(const [x,z] of [[-57.58,.36],[-56.86,3.5],[-55.04,5.8],[-52.44,7.07],
    [37.17,7.08],[40.63,7.31],[43.49,7.22],[47,6.51],[43.75,19.15]])one(x,z)
  for(let i=0;i<26;i++)one(-49.2+i*3.3216,7.46-i*.0115)
  for(const x of [-66.31,-63.07,-56.1,-45.55,-42.36,-39.14,-35.83,-32.66,-25.9,
    -22.41,-19.25,-16.06,-12.84,-5.99,-2.69,.47,3.72,10.41,14.32,17.34,20.55,23.85,30.34,33.89,37.2,40.27]){
    one(x,18.384-x*.001)
  }
}

// Otto Herbert Hajek, Stadtzeichen 69/9. OSM node 1481190835 (197,951.06).
// Two displaced lozenges with a through-opening on a stepped bronze plinth.
function sculpture(ctx){
  const {b}=ctx
  const patina=tint(0x758277,1.52),dark=tint(0x4e5e56,1.29),edge=tint(0x849083,1.41)
  local(ctx,16.98,27.88,.8,()=>{
    b.box(0,.098,0,2.24,.232,2.22,dark,S.steel)
    for(const s of [-1,1]){
      const x=s*.201,z=-s*.219
      b.box(s*.544,.31,z,1.119,.228,1.714,patina,S.steel)
      b.box(x,.57,z,.719,.382,.827,edge,S.steel)
      b.box(x*.357,2.132,z,.394,3.015,.428,patina,S.steel)
      const point=(k,r,d)=>{
        const a=k*Math.PI/2
        return [x+Math.sin(a)*r,4.556+Math.cos(a)*r,z+d]
      }
      for(let j=0;j<4;j++){
        for(const depth of [-.21,.21])b.quad(point(j,1.244,depth),point(j+1,1.244,depth),
          point(j+1,.561,depth),point(j,.561,depth),j%2?edge:patina,S.steel)
        for(const radius of [1.244,.561])b.quad(point(j,radius,-.21),point(j+1,radius,-.21),
          point(j+1,radius,.21),point(j,radius,.21),radius<1?dark:patina,S.steel)
      }
    }
    face(b,-.098,2.374,.446,.113,.171,0xafa785,S.steel)
  })
}

function stationFlags({b,art}){
  // DB flagpoles 1480609256 and 1480609203, both seven metres tall.
  art.tile('railBanner',128,304,(p,w,h)=>{
    p.fillStyle='#fffcf6';p.fillRect(0,0,w,h)
    p.fillStyle='#da1822';p.fillRect(0,h-26,w,26)
    p.strokeStyle='#da1822';p.lineWidth=7
    p.beginPath()
    p.roundRect(11,28,106,74,10);p.stroke()
    print(p,'DB',w/2,69,w*.73,'900 66px Arial','#da1822')
  })
  for(const [x,z] of [[-47.98,43.13],[-45.31,43.16]]){
    b.bar([x,-.01,z],[x,7,z],.086,0xd7d5c9,S.steel,8,.041)
    b.bar([x,0,z],[x,.44,z],.138,iron,S.steel,8)
    b.sphere(x,7.026,z,.069,.069,.069,0xdedbc3,S.steel,6)
    b.bar([x,6.886,z],[x-1.024,6.886,z+.136],.022,0xd6d2c2,S.steel,5)
    const tone=[1.34,1.27,1.14]
    art.stamp('railBanner',[x-.24,4.17,z+.173],[x-1.302,4.051,z+.352],
      [x-1.019,6.839,z+.14],[x-.046,6.839,z],S.matte,tone)
    art.stamp('railBanner',[x-1.302,4.051,z+.371],[x-.24,4.17,z+.192],
      [x-.046,6.839,z+.019],[x-1.019,6.839,z+.159],S.matte,tone)
  }
}

export function buildStreet(ctx){
  bollards(ctx)
  sculpture(ctx)
  stationFlags(ctx)
}

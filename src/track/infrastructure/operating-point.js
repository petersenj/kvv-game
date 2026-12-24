import * as T from 'three'
import {Batch,canvas,decal,place,S} from '../../rendering/geometry.js'
import {getRailGraph} from '../../network/sidetracks-graph.js'

// KVV also lists service stops in depots and at turnbacks. They have
// no mapped passenger platform. Keep a small marker clear of adjacent rails.
const trackNumbers={
  'de:k799:3:3':'P','de:k9021:1:1':'21','de:k9022:2:2':'22',
  'de:k9043:2:2':'43','de:k9044:1:1':'44','de:k9088:1:1':'88'
}
function markerSite(track,s){
  const graph=getRailGraph()
  let best
  for(const z of [-3.6,-5.1,-1.9,-6.5])for(const x of [2.28,-2.28,1.88,-1.88,2.88,-2.88]){
    const [u,,v]=track.at(s-z,x)
    let gap=Math.abs(x)
    for(const edge of graph.nearby(u,v,4))gap=Math.min(gap,graph.project(edge,u,v).distance)
    const cost=Math.min(2.2,gap)-.035*Math.abs(z+3.6)+(x>0?.02:0)
    if(!best||best.cost<cost)best={x,z,gap,cost}
  }
  return best
}
// OSM stop position 14518463574 is painted between the rails of the link.
const groundMarks={k38:14518463574}
function groundMarking(root,track,stop){
  const id=groundMarks[stop.id]
  if(!id)return
  const map=canvas(512,256,g=>{
    g.fillStyle='#eeeeea';g.fillRect(0,0,512,256)
    g.fillStyle='#151b20';g.textAlign='center';g.textBaseline='middle'
    g.font='bold 190px Arial';g.fillText('H',256,136)
  })
  const flat=place(new T.Group(),track,stop.pos)
  // Above the paved track, but below the rail heads.
  const marker=decal(flat,map,[0,.05,0],1,.5,0,-Math.PI/2,false)
  marker.material.side=T.FrontSide
  marker.name='H'
  marker.userData.sourceId=id
  root.updateMatrixWorld(true)
  root.attach(flat)
}
export function buildOperatingPoint(track,stop,mat){
  const root=new T.Group()
  const {x,z,gap}=markerSite(track,stop.pos)
  const ref=trackNumbers[stop.id]||''
  const width=Math.min(.99,Math.max(.43,(gap-1.42)*2))
  const b=new Batch()
  const sign=canvas(576,256,g=>{
    g.fillStyle='#192532';g.fillRect(0,0,576,256)
    g.lineWidth=7;g.strokeStyle='#c9d1c9';g.strokeRect(7,7,562,242)
    g.fillStyle='#ffd755';g.textAlign='center'
    g.font='800 61px Inter'
    g.fillText(stop.id==='k38'?'WENDEGLEIS':'BETRIEBSHALT',288,90,504)
    g.fillStyle='white';g.font='800 96px Inter'
    const name=stop.id.startsWith('special:')?'Forchheim':stop.id==='k798'?'Pfinztalstraße':stop.id==='k9009'?'9009':stop.id==='k38'?'Europaplatz':'West'
    g.fillText(ref?'Gleis '+ref:name,288,207,505)
  })
  // On a very narrow track ladder, hang the plate over the track.
  if(gap<1.6){
    place(root,track,stop.pos-z)
    b.box(0,5.51,0,3.98,.034,.034,0x44484a,S.steel)
    for(const x of [-.146,.146])b.bar([x,5.51,0],[x,4.87,0],.014,0x666869,S.steel)
    b.box(0,4.8,0,width,.4,.06,0x596068,S.steel)
    for(const side of [1,-1])decal(root,sign,[0,4.8,.032*side],width,.4,side===1?0:Math.PI,0,false)
  }else{
    place(root,track,stop.pos-z,x)
    b.box(0,-.045,0,.33,.31,.32,0x89857d,S.concrete)
    b.box(0,.117,0,.19,.037,.19,0x48494a,S.steel)
    b.bar([0,.13,0],[0,2.88,0],.04,0x9ca5a6,S.steel)
    b.box(0,2.58,0,.51,.51,.112,0x202730,S.paint)
    b.box(0,2.05,0,width,.4,.106,0x525a60,S.steel)
    for(const side of [1,-1]){
      b.box(0,2.58,.058*side,.452,.452,.01,0xe9ebe6,S.bright)
      b.box(0,2.58,.065*side,.222,.072,.009,0x12161a)
      for(const h of [-.104,.104])b.box(h,2.58,.065*side,.069,.302,.009,0x12161a)
      decal(root,sign,[0,2.05,.056*side],width,.4,side===1?0:Math.PI,0,false)
    }
  }
  b.mesh(mat.main,root)
  groundMarking(root,track,stop)
  root.userData.platformY=-.15
  root.userData.cameraX=x<0?-3.2:3.2
  return root
}

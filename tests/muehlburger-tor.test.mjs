import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial,DoubleSide,Raycaster,Vector3} from 'three'
import {makeService} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {buildRailMask} from '../src/track/infrastructure/sidetracks-mask.js'
import {railMesh} from '../src/track/infrastructure/sidetracks-mesh.js'

const g=getRailGraph()
const make=(ids,key,...rest)=>new Track(makeService(ids,key),...rest)
const straight=[[['ka','eu','mu','k41'],'S5'],[['k41','mu','eu','ka'],'S5'],
  [['k37','k37w','mu','k41'],'2'],[['k41','mu','k37w','k37'],'2']]
const curves=[[['ka','eu','mu','k7003'],'S1'],[['k7003','mu','eu','ka'],'S1'],
  [['k37','k37w','mu','k7003'],'2'],[['k7003','mu','k37w','k37'],'2'],
  [['k41','mu','k7003','k5'],'2'],[['k7003','mu','k41'],'2']]
// Both running rails between the head of the ramp and the platform ends.
function rails(track){
  const points=[]
  for(let s=0;s<=track.route.end;s+=.5){
    const f=track.frame(s)
    if(f.x>-960||f.x<-1220||f.z<-900)continue
    const [u,,v]=track.opposite.at(s)
    points.push([f.x,f.z],[u,v])
  }
  return points
}

test('Every line follows the mapped rail pair at Mühlburger Tor',()=>{
  for(const [ids,key] of [...straight,...curves]){
    const points=rails(make(ids,key))
    assert.ok(points.length>200)
    for(const [x,z] of points){
      const gap=Math.min(...g.nearby(x,z,3).map(e=>g.project(e,x,z).distance))
      assert.ok(gap<.35,ids.join()+' '+x+' '+z+' '+gap)
    }
  }
})

test('The turn to Schillerstraße stays on its own rails, also after a late change of route',()=>{
  const old=make(['k37','k37w','mu','k41'],'2'),out=['k37','k37w','mu','k40','k602']
  for(const track of [make(out,'3'),make(['k602','k40','mu','k37w','k37'],'3'),
    make(['ka','eu','mu','k40','k602'],'S5'),make(out,'3',old,900),make(out,'3',old,1090)]){
    let seen=0
    for(let s=0;s<=track.route.end;s++){
      const f=track.frame(s)
      if(f.x>-1230||f.x<-1365||f.z<-835||f.z>-755)continue
      seen++
      const [u,,v]=track.opposite.at(s)
      for(const [x,z] of [[f.x,f.z],[u,v]]){
        const gap=Math.min(...g.nearby(x,z,3).map(e=>g.project(e,x,z).distance))
        assert.ok(gap<.35,track.route.ids.join()+' '+s+' '+gap)
      }
    }
    assert.ok(seen>150)
  }
})

test('Lines along Kaiserallee pass Mühlburger Tor without winding',()=>{
  for(const [ids,key] of straight){
    const track=make(ids,key),yaws=[]
    for(let s=0;s<=track.route.end;s+=2){
      const f=track.frame(s)
      if(f.x<-965&&f.x>-1220)yaws.push(f.a)
    }
    // From 88 to 85 degrees over 250 m, with some play at each survey node.
    assert.ok(Math.max(...yaws)-Math.min(...yaws)<.09,ids.join())
  }
})

test('The rails along Kaiserallee stay connected when Grashofstraße is selected',()=>{
  const through=make(...straight[0]),tracks=curves.slice(0,4).map(args=>make(...args))
  for(const from of [1100,1240])tracks.push(make(...curves[0],through,from))
  const pair=[[[-958,-809.36],[-972.19,-809.58],[-988.08,-809.76],[-1008.37,-810.7],[-1030.89,-811.22],[-1044.2,-812.3]],
    [[-958,-805.74],[-978.85,-806.7],[-1008.19,-807.7],[-1030.99,-808.41]]]
  const down=new Vector3(0,-1,0),material=new MeshBasicMaterial({side:DoubleSide})
  for(const track of tracks){
    const root=new Group(),mask=buildRailMask(track),driven=rails(track)
    for(const ix of [-9,-8])for(const iz of [-8,-7,-6]){
      const ranges=g.ranges(ix,iz)
      if(ranges)railMesh(g,ranges,mask(ix,iz),ix,iz,0,material,root)
    }
    root.updateMatrixWorld(true)
    for(const path of pair)for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[u,v]=path[i],n=Math.ceil(Math.hypot(u-a,v-b))
      for(let k=0;k<=n;k++){
        const x=a+(u-a)*k/n,z=b+(v-b)*k/n
        if(x>-960||driven.some(p=>Math.hypot(p[0]-x,p[1]-z)<.5))continue
        const hits=new Raycaster(new Vector3(x,13,z),down,0,1.9).intersectObject(root)
        assert.ok(hits.length,track.route.ids.join()+' gap at '+x+' '+z)
      }
    }
  }
})

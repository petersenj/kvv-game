import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeService} from '../src/network/network.js'
import {Track} from '../src/track/track.js'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {rampWall} from '../src/track/ramp-tracks.js'

const centre=[-690,-779]
const run=(ids,key)=>{
  const service=makeService(ids,key),track=new Track(service),frames=[]
  for(let s=0;s<=service.end;s++){
    const f=track.frame(s)
    if(f.x>-950&&f.x<-615)frames.push({...f,s})
  }
  return {service,track,frames}
}
// Angle around the ring. With z pointing south, a counter-clockwise run
// on the map makes this angle decrease.
const turned=frames=>{
  let sum=0
  for(let i=1;i<frames.length;i++){
    const [a,b]=[frames[i-1],frames[i]].map(f=>Math.atan2(f.z-centre[1],f.x-centre[0]))
    sum+=Math.atan2(Math.sin(b-a),Math.cos(b-a))
  }
  return sum
}

test('Both directions run counter-clockwise on their own mapped rail at Kaiserplatz',()=>{
  const g=getRailGraph()
  for(const [ids,key,south] of [
    [['k37','k37w','mu','k41'],'2',false],[['k41','mu','k37w','k37'],'2',true],
    [['k37','k37w','k38'],'5 Europaplatz'],[['k38','k37w','k37'],'5 Europaplatz'],
    [['k41','mu','k38'],'5 Wende'],[['k38','mu','k41'],'5 Wende']
  ]){
    const {track,frames}=run(ids,key)
    assert.ok(turned(frames)<-1,ids.join())
    for(const f of frames){
      const gap=Math.min(...g.nearby(f.x,f.z,3).map(e=>g.project(e,f.x,f.z).distance))
      assert.ok(gap<.4,ids.join()+' '+f.s+' '+gap)
      assert.ok(track.singleAt(f.s),'No second track may join at '+f.s)
      if(south!=null&&f.x>-705&&f.x<-675)assert.equal(f.z>centre[1],south)
    }
  }
})

test('Europaplatz (Wende) lies on the western link, and trams leave it forwards',()=>{
  const heading=(ids,key,index)=>{
    const {service,track}=run(ids,key),stop=service.stops[index],f=track.frame(stop.pos)
    assert.ok(Math.hypot(f.x+729.5,f.z+769.26)<.6)
    return f.a
  }
  const all=[heading(['k37w','k38'],'5 Europaplatz',1),heading(['mu','k38'],'5 Wende',1),
    heading(['k38','k37w'],'5 Europaplatz',0),heading(['k38','mu'],'5 Wende',0)]
  for(const a of all)assert.ok(Math.abs(Math.atan2(Math.sin(a-all[0]),Math.cos(a-all[0])))<.06)
})

test('Each surface direction passes the Gottesauer Platz ramp on its own mapped rail',()=>{
  const g=getRailGraph()
  const axis=x=>-545.51+(x-1622.34)*(545.51-491.18)/(1804.43-1622.34)
  for(const [ids,south] of [[['k80','k3','go','k7'],true],[['k7','go','k3','k80'],false]]){
    const service=makeService(ids,'1 Oberirdisch'),track=new Track(service)
    let seen=0
    for(let s=0;s<=service.end;s++){
      const f=track.frame(s)
      if(f.x<1545||f.x>1850)continue
      seen++
      const gap=Math.min(...g.nearby(f.x,f.z,3).map(e=>g.project(e,f.x,f.z).distance))
      assert.ok(gap<.4,ids.join()+' '+s+' '+gap)
      assert.ok(track.singleAt(s),'No second track may join at '+s)
      if(f.x>1622&&f.x<1804){
        assert.equal(f.z>axis(f.x),south)
        assert.ok(Math.abs(f.z-axis(f.x))>4.6)
      }
    }
    assert.ok(seen>250)
  }
})

test('Both cuttings leave room for trams on the ramp and on both sides',()=>{
  for(const [ids,site] of [[['eu','mu'],'mu'],[['du','go'],'go'],[['go','du'],'go']]){
    const service=makeService(ids,'S5'),track=new Track(service),[ramp]=service.ramps
    const [from,to]=[ramp.mouth,ramp.street].sort((a,b)=>a-b)
    for(let s=from;s<to;s+=2)for(const side of [-1,1]){
      // The walls end shortly before the ramp reaches the street.
      if(track.level(s)>11.42)continue
      const {rail,wall}=rampWall(track,s,side,site)
      assert.ok(wall-.221>1.875+1.325,site+' ramp '+s)
      assert.ok(rail-1.325>wall+.221,site+' street '+s+' '+rail+' '+wall)
    }
  }
})

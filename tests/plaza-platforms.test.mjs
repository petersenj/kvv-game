import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D} from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {plazaPlatform} from '../src/stations/hbf/plaza-platform-geometry.js'
import {plazaOutline,plazaSections,plazaLevel,plazaSurface,plazaRail} from '../src/stations/hbf/plaza-platforms.js'
import {fromPlan,toPlan,localZ} from '../src/stations/hbf/plaza-survey.js'
import {trainFollower} from '../src/vehicles/train-running.js'
import {localLengths,localPitch,doorCenters} from '../src/vehicles/vehicle-layout.js'
import {regionalLengths,regionalPitch} from '../src/vehicles/models/et-2010.js'
import {departures,boardingChoice} from '../src/ui/visits.js'
import {Track} from '../src/simulation/simulation.js'
import {stationDiagram} from '../src/ui/map/map-station.js'
import {stopTarget} from '../src/simulation/boarding.js'

const refs=[21,22,23,24]
const close=(a,b)=>Math.abs(a-b)<.00001
function* approaches(){
  const seen=new Set()
  for(const trip of departures('k89')){
    for(const ref of boardingChoice(trip).refs){
      const key=[trip.ids[trip.first-1],ref,trip.next].join('/')
      if(seen.has(key))continue
      seen.add(key)
      const choice=boardingChoice(trip,ref),track=new Track(choice.service)
      yield {ref:+ref,choice,track,stop:choice.service.stops[choice.service.first],key}
    }
  }
}

test('Four forecourt outlines and elevations agree with the 3D surfaces and station map',()=>{
  const {choice}=approaches().next().value
  const plan=stationDiagram('k89',choice)
  assert.equal(plan.ramps.length,4)
  for(const ref of refs){
    const face=plan.platforms.find(p=>p.edges.some(e=>e.ref===String(ref)))
    assert.deepEqual(face.ring,plazaOutline(ref).map(fromPlan))
    const rows=plazaSections(ref)
    const raised=rows.filter(q=>close(q[3]-plazaRail,.34))
    if(ref===22||ref===23)assert.ok(close(raised.at(-1)[0]-raised[0][0],10))
    else assert.equal(raised.length,0)
    const floor=new Batch(),rails=new Batch()
    plazaPlatform(floor,rails,ref)
    assert.ok(floor.p.every(Number.isFinite)&&rails.p.every(Number.isFinite))
    assert.equal(rails.p.length>0,raised.length>0)
    for(let i=1;i<rows.length;i++){
      const [x,a,b,h]=rows[i-1],[u,c,d,y]=rows[i]
      assert.ok(u>x)
      assert.ok(Math.abs((h-y)/(u-x))<.06)
      const mid=(x+u)/2
      assert.ok(close(plazaSurface(mid,(a+b+c+d)/4),(h+y)/2))
      assert.equal(plazaSurface(mid,localZ(ref,mid)),null)
    }
  }
})

test('The first two tram doors open at the 34 cm plates, the other doors at the original 15 cm kerbs',()=>{
  for(const {track,stop,ref,key} of approaches()){
    for(const [i,d] of doorCenters.entries()){
      const [x,,z]=track.at(stopTarget(track,stop)-d,1.9)
      const [u,v]=toPlan([x,z])
      const target=i<2&&(ref===22||ref===23)?.34:.15
      assert.ok(close(plazaLevel(ref,u)-plazaRail,target),key+' door '+i)
      assert.ok(close(plazaSurface(u,v)-plazaRail,target),key+' face '+i)
    }
  }
})

test('Actual articulated car sections clear both sides of the forecourt ramps',()=>{
  // Widths at the lower skirt, narrow vertical panel seam, and outer
  // sill. The position and yaw of each section come from the driver model.
  const cars=Array.from({length:3},()=>new Object3D())
  for(const regional of [false,true]){
    const lengths=regional?regionalLengths:localLengths
    const follow=trainFollower(cars,lengths,regional?regionalPitch:localPitch)
    const corners=lengths.map((len,i)=>{
      const end=regional?2.206:1.048,a=i===0?end:0,b=i===2?len-end:len
      const out=[]
      for(const z of [a,(a+b)/2,b]){
        if(regional)out.push([1.194,.203,z],[1.286,.324,z])
        else out.push([1.202,.167,z],[1.292,.31,z])
      }
      if(!regional){
        const offset=lengths.slice(0,i).reduce((sum,n)=>sum+n+localPitch,0)
        const doors=doorCenters.map(z=>z-offset).filter(z=>z>a&&z<b)
        for(const z of doors)out.push([1.356,.3415,z-.75],[1.356,.3415,z+.75])
        const cuts=[a,...doors.flatMap(z=>[z-.776,z+.776]),b]
        for(let j=0;j<cuts.length;j+=2){
          const width=cuts[j+1]-cuts[j],n=Math.max(1,Math.round(width/1.98))
          for(let k=1;k<n;k++)out.push([1.3075,.199,cuts[j]+k*width/n])
        }
      }
      return out
    })
    for(const {track,stop,key} of approaches()){
      for(let d=stop.index?-84:0;d<90;d+=.42){
        follow(track,stop.pos+d,0,false)
        for(let i=0;i<cars.length;i++){
          const m=cars[i].matrix.elements
          for(const [x,y,z] of corners[i])for(const side of [-1,1]){
            const [u,v]=toPlan([m[12]+side*x*m[0]+z*m[8],m[14]+side*x*m[2]+z*m[10]])
            const level=plazaSurface(u,v)
            if(level!==null&&level+.003>=y)assert.fail(key+' body contact at '+[u,v,y].join(', '))
          }
        }
      }
    }
  }
})

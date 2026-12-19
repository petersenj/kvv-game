import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stations,network } from '../src/network/network.js'
import { stationName,stationList,matchStation,searchStations,departures,boardingChoice } from '../src/ui/visits.js'
import { Simulation } from '../src/simulation/simulation.js'
import { surfaceBins } from '../src/world/terrain/surfaces.js'
import atlas from '../src/data/surface-data.json' with {type:'json'}

test('The search finds every boarding point by name and allows starting a drive there',()=>{
  assert.equal(stationList.length,Object.keys(stations).length)
  const ids=new Set()
  for(const id of stationList){
    const name=stationName(id)
    assert.equal(matchStation(name),id,name)
    assert.equal(searchStations(name)[0],id,name)
    const trips=departures(id)
    assert.ok(trips.length,name)
    const choice=boardingChoice(trips[0])
    const sim=new Simulation(choice.service)
    assert.equal(sim.here.id,id,name)
    assert.equal(sim.next.id,trips[0].next,name)
    assert.equal(sim.doorMode,sim.here.technical?'closed':'open',name)
    assert.ok(Number.isFinite(sim.track.frame(sim.s).x))
    ids.add(id)
  }
  assert.equal(ids.size,466)
})

test('Every offered starting track retains the selected rail and next stop',()=>{
  const exercised=new Set()
  for(const id of stationList){
    for(const trip of departures(id)){
      const choice=boardingChoice(trip)
      if(choice.refs.length<2)continue
      assert.equal(new Set(choice.refs).size,choice.refs.length)
      for(const ref of choice.refs){
        const {selected,service}=boardingChoice(trip,ref)
        assert.equal(selected,ref,id+' '+trip.key)
        assert.equal(service.ids[service.first],id)
        assert.equal(service.stops.slice(service.first+1).find(s=>!s.nonstop).id,trip.next)
        exercised.add(id+'/'+ref)
      }
    }
  }
  for(const ref of ['1','2','3'])assert.ok(exercised.has('08215:1551/'+ref))
  assert.ok(exercised.size>100)
})

test('The search distinguishes the mainline station, tram platforms, tunnel and the two Marktplatz halls',()=>{
  for(const [text,id] of [
    ['Bahnhofsvorplatz','k89'],['Karlsruhe Hbf','k90'],['Durlach DB','k801'],
    ['Durlach Tram','k802'],['Bretten Bf','08215:1551'],['Bretten','08215:1551'],
    ['Marktplatz Kaiserstraße','ka'],['Marktplatz Pyramide','py'],['Kronenplatz U','kr'],
    ['Durlacher Tor oberirdisch','k3'],['Muehlburger Tor','mu']
  ])assert.equal(searchStations(text)[0],id,text)
  assert.deepEqual(searchStations('Q0__Nirgends'),[])
})

test('Every passenger location has an addressable embedded ground survey, on both sides of tile seams',()=>{
  const ids=stationList.filter(id=>!network.technical.includes(id))
  // The Durlacher Stachus junction keeps its survey without a passenger stop.
  assert.equal(ids.length,454)
  assert.deepEqual(Object.keys(atlas.index).sort(),[...ids,'k798'].sort())
  const bytes=Buffer.from(atlas.webp,'base64')
  assert.equal(bytes.subarray(8,12).toString(),'WEBP')
  assert.ok(atlas.cols*atlas.edge<=4096&&atlas.rows*atlas.edge<=4096)
  const cells=new Set()
  for(const [x,z,radius,col,row] of Object.values(atlas.index)){
    const cell=col+row*atlas.cols
    assert.ok(!cells.has(cell)&&row<atlas.rows&&col<atlas.cols)
    cells.add(cell)
    for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){
      const tiles=surfaceBins.get(Math.floor((x+dx)/192)+','+Math.floor((z+dz)/192))
      assert.ok(tiles.some((v,i)=>i%4===0&&v===x&&tiles[i+1]===z&&tiles[i+3]===cell))
    }
  }
})

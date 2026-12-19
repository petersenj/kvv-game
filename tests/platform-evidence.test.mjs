import { test } from 'node:test'
import assert from 'node:assert/strict'
import survey from '../src/data/regional-platforms-data.json' with {type:'json'}
import avg from '../scripts/avg-platform-heights.json' with {type:'json'}
import db from '../scripts/db-platform-heights.json' with {type:'json'}
import { regionalSurvey } from '../src/stations/regional/regional-platforms-data.js'
import { hasProfile } from '../src/stations/regional/platform-profile.js'
import { railDirections,railChoice } from '../src/network/rail-drive.js'
import { stationDiagram } from '../src/ui/map/map-station.js'

function choices(id,ref){
  const directions=railDirections(id).filter(d=>d.options.some(o=>o.entry.ref===ref))
  assert.equal(directions.length,2,id+' / '+ref)
  return directions.map(d=>stationDiagram(id,railChoice(d,ref,id.startsWith('07334:')?'S5':'S4')))
}

test('Supplemental records leave every imported boarding level, outline and existing source intact',()=>{
  let count=0,documented=0,profiled=0,unresolved=0
  for(const [id,station] of Object.entries(survey.stops)){
    const updated=regionalSurvey({id})
    assert.equal(updated.platforms.length,station.platforms.length)
    for(const [i,p] of station.platforms.entries()){
      const current=updated.platforms[i]
      count++
      assert.equal(current.osm,p.osm)
      assert.equal(current.height,p.height)
      assert.equal(current.outline,p.outline)
      assert.equal(current.edges,p.edges)
      const official=avg.stops[id]?.[p.osm]||db.stops[id]?.[p.osm]
      if(official){
        assert.equal(current,p)
        assert.equal(Math.round(current.height*100),official.height)
        documented++
      }else if(hasProfile(p)){
        assert.equal(current,p)
        profiled++
      }else if(!current.operator&&!current.publishedFaces)unresolved++
    }
  }
  assert.equal(count,496)
  assert.equal(documented,456)
  assert.equal(profiled,23)
  assert.equal(unresolved,12)
})

test('Karlsruhe Hbf 102 publishes two heights and one usable length without inventing a ramp',()=>{
  const platform=regionalSurvey({id:'k90'}).platforms.find(p=>p.osm==='w173915486')
  assert.equal(hasProfile(platform),false)
  assert.match(platform.lengthSource,/STEL_ID%3A252009$/)
  for(const {dimensions:d} of choices('k90','102')){
    assert.equal(d.operator,'DB')
    assert.deepEqual(d.heights,[38,76])
    assert.equal(d.length,163)
    assert.match(d.source,/Karlsruhe-Hbf-/)
    assert.equal(d.profile,false)
  }
})

test('The Grötzingen register applies to track 3 only, even when starting on the shared island',()=>{
  for(const {dimensions:d} of choices('k1521','3')){
    assert.equal(d.height,38)
    assert.equal(d.length,129)
    assert.equal(d.operator,'DB')
    assert.match(d.source,/STEL_ID%3A251948$/)
  }
  for(const ref of ['1','2'])for(const plan of choices('k1521',ref))assert.equal(plan.dimensions,undefined)
})

test('The Wörth district plan identifies only the three stations added in 2003',()=>{
  for(const [id,ref] of [['07334:1736','–'],['07334:1738','2'],['07334:1738','3'],['07334:1739','–']]){
    for(const {dimensions:d} of choices(id,ref)){
      assert.equal(d.height,55)
      assert.equal(d.operator,'NVP Germersheim 2004–2008')
      assert.match(d.source,/nvp_landkreis_germersheim.pdf#page=11$/)
    }
  }
  for(const id of ['07334:1734','07334:1735']){
    for(const p of regionalSurvey({id}).platforms)assert.equal(p.operator,undefined)
  }
})

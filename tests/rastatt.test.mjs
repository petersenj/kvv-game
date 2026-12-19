import {test} from 'node:test'
import assert from 'node:assert/strict'
import {closest} from '../src/network/berths.js'
import {Track,lines,route} from '../src/simulation/simulation.js'

// Three points on OSM way 1230923510. Restoring its mesh is not enough:
// a departure from the fallback track 5 can still use the opposing rail.
const southbound=[[-13680.83,19812.71],[-13716.93,20051.46],[-13750.15,20216.93]]
for(const line of ['S7','S71']){
  test(line+' follows separate running rails between Rastatt and Haueneberstein',()=>{
    for(const reverse of [false,true]){
      const service=route(lines.findIndex(l=>l.id===line),reverse)
      const track=new Track(service)
      const rastatt=service.ids.indexOf('08216:1844')
      const next=service.ids.indexOf('08211:35110')
      assert.equal(service.stops[rastatt].railRef,reverse?'4':'3')
      const i=Math.min(rastatt,next)
      for(const point of southbound){
        const s=service.stops[i].pos+closest(service.legs[i],point).at
        const {x,z}=track.frame(s)
        const gap=Math.hypot(x-point[0],z-point[1])
        assert.ok(reverse?gap>3.5&&gap<4.5:gap<.25,'offset '+gap+' m')
        if(!reverse){
          assert.equal(track.speeds.at(s).limit,160)
          assert.equal(track.speeds.at(s).estimated,false)
        }
      }
    }
  })
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { elevationNear } from '../src/track/gradients.js'
import { chooseBranch } from '../src/network/network.js'
import { Simulation,Track,lines,route } from '../src/simulation/simulation.js'
import { reliefDrop,reliefTile,roadDrop } from '../src/world/terrain/relief.js'
import { tunnels } from '../src/world/tunnels/line-tunnels-path.js'
import { tunnelGrade } from '../src/world/tunnels/line-tunnels-grade.js'
import { carveCutting,lowBridgeAt } from '../src/world/tunnels/nordstadt-cutting.js'

const s1=route(lines.findIndex(l=>l.id==='S1'),false),track=new Track(s1)
const stop=s1.stops.find(q=>q.name==='Knielinger Allee').pos
const tube=tunnels.find(t=>t.underpass==='Franz-Lust-Straße')
const rows=[]
for(let s=stop-2200;s<stop+20;s+=5){
  const f=track.frame(s)
  if(f.x>-1700&&f.x<-1470&&f.z>-3750&&f.z<-1700)rows.push({...f,s,h:f.y-11.5})
}
assert(rows.length>350)

test('The S1 runs below street level from Knielinger Allee to Haus Bethlehem',()=>{
  for(const r of rows){
    if(r.z>-3650&&r.z<-2000){
      assert(r.h<-4&&r.h>-5.8,`${r.z}: ${r.h}`)
      assert(Math.abs(r.h-elevationNear(r.x,r.z,r.b,-r.c,9,NaN))<.1)
    }
  }
  for(let i=1;i<rows.length;i++)
    assert(Math.abs(rows[i].h-rows[i-1].h)<.055*(rows[i].s-rows[i-1].s)+.01)
})

test('The land beside the cutting stays at street level and never covers the rails',()=>{
  for(const r of rows){
    if(r.z<-3600||r.z>-2140)continue
    assert(-reliefDrop(r.x,r.z)-.2<r.h+.05,`${r.z}`)
    assert(Math.max(-reliefDrop(r.x+30*r.c,r.z+30*r.b),-reliefDrop(r.x-30*r.c,r.z-30*r.b))>-2.6,`${r.z}`)
  }
})

test('The road above the tunnel is at street level with room for the contact wire',()=>{
  assert(tube.height>4.76)
  for(let s=2;s<tube.length;s+=2){
    const f=tube.frame(s),road=11.3-roadDrop(f.x,f.z)
    assert(Math.abs(road-11.3)<.8)
    assert(road>11.5+tunnelGrade(tube)(s)+tube.height)
    assert(lowBridgeAt(f.x,f.z))
  }
})

test('Carving the walls leaves the ground survey and distant land unchanged',()=>{
  const grid=reliefTile(-9,-11),before=grid.slice(),cut=carveCutting(grid,-9,-11)
  assert.deepEqual(grid,before)
  let changed=0
  for(let i=0;i<97*97;i++){
    assert(cut[i]>=grid[i])
    if(cut[i]===grid[i])continue
    changed++
    const x=-9*192+2*(i%97)
    assert(x>-1690&&x<-1630)
  }
  assert(changed>100)
})

test('The Haus Bethlehem loop is as deep as the platforms it connects',()=>{
  const service=route(lines.findIndex(l=>l.id==='S1'),true)
  const branch=service.branches.find(b=>b.kind==='loop'&&service.ids[b.stationIndex]==='k1106')
  const turn=new Simulation(chooseBranch(service,branch,1),true)
  turn.current=branch.stationIndex-1
  turn.s=turn.service.end+7
  turn.v=15;turn.doors=0;turn.doorMode='closed'
  turn.pass()
  let count=0,last
  for(let s=turn.s-60;s<turn.s+330;s+=4){
    const f=turn.track.frame(s),h=f.y-11.5
    if(last!==undefined)assert(Math.abs(h-last)<.2,`${s}: ${last} to ${h}`)
    last=h
    // The eastern half is well clear of the through tracks.
    if(f.x< -1550||f.z>-3380||f.z< -3460)continue
    count++
    assert(h<-4&&h>-5,`${f.z}: ${h}`)
    assert(Math.abs(h+reliefDrop(f.x,f.z)+.2)<.45,`${f.z}: ${h}`)
  }
  assert(count>20)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {createTunnelExit,exitAhead,reveal} from '../src/world/tunnel-exit.js'
import {streamLandscape} from '../src/world/landscape.js'
import {Track,lines,route} from '../src/simulation/simulation.js'

const track=new Track(route(lines.findIndex(l=>l.id==='2')))
const mouth=track.route.ramps.find(r=>!r.down).mouth

test('The surface is prepared only on the way out of a tunnel and within the loaded survey',()=>{
  for(const radius of [295,365,445,545]){
    const start=[...Array(700).keys()].map(d=>700-d).find(d=>exitAhead(track,mouth-d,radius))
    assert.ok(start>reveal+100,'There is time for the tiles at '+radius+' m')
    // Tiles around the reveal point, seen from the train.
    assert.ok(start-reveal+radius<=750)
    assert.equal(exitAhead(track,mouth-start+1,radius).mouth,mouth)
    assert.equal(exitAhead(track,mouth-reveal+1,radius),undefined)
  }
  const down=track.route.ramps.find(r=>r.down).mouth
  for(let d=-600;d<=600;d+=20)assert.equal(exitAhead(track,down+d,445),undefined)
})

test('Prepared layers stay hidden, take turns and return when the train gets there',()=>{
  const seen=[]
  const layer=name=>{
    const root=new Group()
    root.userData.update=sim=>seen.push([name,sim.s,sim.time])
    return root
  }
  const world={plan:{distance:445},streets:new Map([['0,0',new Group()]]),scene:new Scene(),mat:{main:{},shared:new Set()},track}
  for(const name of ['terrain','adjacent','traffic','catenary','railSignals'])world[name]=layer(name)

  const exit=createTunnelExit(),sim={track,s:mouth-900,time:7}
  assert.equal(exit.prepare(world,sim),false)
  assert.equal(seen.length,0)
  sim.s=mouth-reveal-50
  assert.equal(exit.prepare(world,sim),true)
  assert.equal(seen.length,1)
  assert.deepEqual(seen[0],['terrain',mouth,7])
  assert.equal(sim.s,mouth-reveal-50)
  for(const root of [world.terrain,world.adjacent,world.traffic,world.catenary,world.railSignals])assert.equal(root.visible,false)
  assert.ok([...world.streets.values()].every(tile=>!tile.visible))
  sim.s=mouth-reveal+1
  assert.equal(exit.prepare(world,sim),false)
  assert.ok(world.catenary.visible&&world.adjacent.visible&&world.railSignals.visible)
})

test('A start underground just before the portal does not leave the surface hidden',()=>{
  const world={plan:{distance:0},streets:new Map(),scene:new Scene(),mat:{main:{},shared:new Set()},track,
    renderer:{getRenderTarget:()=>null,setRenderTarget(){},render(){}}}
  const roots=['terrain','adjacent','traffic','catenary','railSignals'].map(name=>{
    const root=world[name]=new Group()
    root.userData.update=()=>{}
    world.scene.add(root)
    return root
  })
  // Inside the reveal distance, but still below ground.
  const s=Array.from({length:reveal},(_,i)=>mouth-reveal+1+i).find(s=>{const {y,level=y}=track.frame(s);return level<=2.65})
  // The street tile right above the train.
  const {x,z}=track.frame(s),[ix,iz]=[x,z].map(v=>Math.floor(v/192)),tile=new Group()
  Object.assign(tile.userData,{x:(ix+.5)*192,z:(iz+.5)*192,buildingItems:[]})
  world.streets.set(ix+','+iz,tile)
  world.scene.add(tile)
  const exit=createTunnelExit(),sim={track,s,time:0}
  assert.equal(exit.prepare(world,sim),false)
  exit.warm(world,sim)
  exit.draw(world,null)
  assert.ok(roots.every(root=>!root.visible),'The warm-up hides what it drew')
  assert.deepEqual([...world.streets.values()],[tile])
  assert.equal(tile.visible,false)
  assert.equal(exit.prepare(world,sim),false)
  assert.ok(roots.every(root=>root.visible))
  // The world streams the tiles next, which brings them back.
  streamLandscape(world,sim)
  assert.deepEqual([...world.streets.values()],[tile])
  assert.equal(tile.visible,true)
  // The next trip has new terrain and tiles, and warms them up again.
  exit.reset()
  exit.warm(world,sim)
  exit.draw(world,null)
  assert.ok([...roots,tile].every(root=>!root.visible))
})

test('An explicit warm-up budget limits even the very first tile',()=>{
  const world={plan:{distance:445},streets:new Map(),scene:new Scene(),mat:{main:{},shared:new Set()}}
  const sim={s:0,track:{route:{ramps:[]},frame:()=>({x:1e6,z:1e6,y:11.5})}}
  for(let n=1;n<=2;n++){
    streamLandscape(world,sim,1)
    assert.equal(world.streets.size,n)
  }
})

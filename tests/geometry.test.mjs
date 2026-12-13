import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lines,route,chooseBranch } from '../src/network.js'
import { Track } from '../src/simulation.js'

test('A metre-by-metre check of every line in either direction has no discontinuities or hairpins',()=>{
  let traversed=0
  for(const [i,l] of lines.entries())for(const reverse of [false,true]){
    const service=route(i,reverse)
    let t=new Track(service)
    for(let s=0;s<service.end;s++){
      if(s>service.stops[t.high].pos)t=new Track(service,null,undefined,t.high)
      const j=s+600,h=t.yaw[j]-t.yaw[j-1]
      const yaw=Math.abs(Math.atan2(Math.sin(h),Math.cos(h)))
      const step=Math.hypot(t.east[j+1]-t.east[j-1],t.north[j+1]-t.north[j-1])*.5
      if(!(yaw<.068&&step>.62&&step<1.38))
        assert.fail(l.id+' at '+s+' m, '+yaw+' rad/m, '+step+' m')
    }
    traversed+=service.end
  }
  assert.ok(traversed>1e6)
})

test('Every reachable point setting keeps the current tram still and leads to a continuous route',()=>{
  const seen=new Set(),problems=[]
  for(const [i] of lines.entries())for(const reverse of [false,true]){
    const svc=route(i,reverse),ids=svc.ids
    let track=new Track(svc)
    for(const branch of svc.branches){
      const j=branch.stationIndex
      if(track.high<=j&&j<ids.length-1)track=new Track(svc,null,undefined,j)
      for(const [k,opt] of branch.options.entries()){
        if(k===branch.index)continue
        const key=[svc.key,ids[j-1],ids[j],ids[j+1],branch.kind||'',opt.id].join(' ')
        if(seen.has(key))continue
        seen.add(key)
        const next=chooseBranch(svc,branch,k-branch.index)
        const updated=next.branches.find(n=>n.stationIndex===j&&branch.kind===n.kind)
        if(!updated||updated.options[updated.index].id!==opt.id||updated.pos<branch.pos-2)
          problems.push([key,'lost selection'])
        if(next.stops[j].turnback&&!svc.stops[j].turnback)problems.push([key,'unexpected reversal'])
        const approach=Math.max(j-(branch.pos<svc.stops[j].pos?1:0),0)
        const alt=new Track(next,track,branch.pos,approach)
        for(const d of [2.1,14,25,39]){
          const a=track.frame(branch.pos-d),b=alt.frame(branch.pos-d)
          const gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
          if(gap>.08){problems.push([key,'approach moved',gap]);break}
        }
        const start=Math.floor(branch.pos)
        for(let s=start;s<Math.min(next.end,Math.max(start+120,next.stops[j].pos+40));s++){
          const a=alt.frame(s),p=alt.frame(s+1),h=p.a-a.a
          const gap=Math.hypot(a.x-p.x,a.z-p.z)
          const yaw=Math.abs(Math.atan2(Math.sin(h),Math.cos(h)))
          if(!(yaw<.104&&gap>.48&&gap<1.52)){
            problems.push([key,'discontinuity',s-start,yaw,gap]);break
          }
        }
      }
    }
  }
  assert.ok(seen.size>1400)
  assert.equal(problems.length,0,JSON.stringify(problems.slice(0,8)))
})

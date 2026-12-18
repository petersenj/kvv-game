import shortLoops from './short-loops.json' with {type:'json'}
import terminals from './terminal-rails.json' with {type:'json'}
import schedule from './network-data.json' with {type:'json'}
import { platformCode } from './platform-codes.js'

// Bad Herrenalb track 1: the S1 enters the clockwise circuit from the
// northeast and reaches the platform facing the departing direction.
// Coordinates follow the node-connected rails in sidetracks-data.json.
const herrenalb={
  previous:'08235:9711',next:'08235:9711',join:160,ref:'1',length:0,link:[],
  arrive:[
    [2822.68,22326.07],[2822.07,22327.38],[2820.08,22331.72],[2803.43,22367.76],
    [2790.93,22394.99],[2790.64,22395.56],[2789.38,22398.17],[2788.71,22399.62],
    [2787.77,22402.28],[2786.57,22408.44],[2786.41,22412.7],[2787.01,22416.95],
    [2788.88,22421.62],[2791.37,22425.69],[2794.53,22429.13],[2797.77,22431.47],
    [2803.11,22433],[2806.08,22433.48],[2809.53,22434.05],[2813.03,22433.89],
    [2814.39,22433.83],[2818.13,22432.79],[2822.75,22430.19],[2826.17,22427.2],
    [2829.37,22423.37],[2831.67,22419.3],[2834.45,22412.78],[2837.11,22404.74],
    [2838.69,22398.46],[2840.36,22391.67],[2841.08,22388.68],[2844.58,22374.11],
    [2846.27,22364.26],[2846.94,22358.1],[2847.67,22350.16],[2848.07,22339.76],
    [2848.21,22336.26],[2848.08,22332.76],[2847.87,22326.69],[2848.59,22314.99],
    [2850.83,22300.42],[2852.22,22294.38],[2855.91,22283.96],[2859.09,22274.6],
    [2862.59,22265.99],[2863.76,22263.34],[2865.67,22259.31],[2875.21,22239.54],
    [2877.15,22235.53],[2882.07,22224.89],[2885.5,22216.36],[2886.86,22212.31]
  ],
  leave:[
    [2822.68,22326.07],[2823.26,22324.74],[2823.3,22324.64],[2825.65,22319.48],
    [2828.69,22312.79],[2831.93,22306.4],[2834.88,22300.8],[2838.25,22294.6],
    [2843.36,22285.92],[2849.31,22276.42],[2852.25,22272.17],[2858.99,22262.54],
    [2860.71,22260.21],[2865.36,22254.32],[2868.78,22249.31],[2871.99,22244.35],
    [2877.15,22235.53],[2882.07,22224.89],[2885.5,22216.36],[2886.86,22212.31]
  ]
}

// Arrivals and departures follow the orientation of the mapped service.
// Several Karlsruhe stops sit on the same rail before or after a loop.
// Others have distinct boarding positions linked by an unserved section.
export function terminalAt(ids,index,key,selected){
  const turn=ids[index]==='08235:9558'&&key.split(' ')[0]==='S1'?herrenalb:
    terminals[ids[index]]??shortLoops[ids[index]]
  if(!turn)return
  if(ids[index]==='k501'){
    // Both arms share the same rails beside Honsellstraße. Trips to
    // Betriebshof West continue straight through the station instead.
    if(index&&index<ids.length-1||!['k58','k101'].includes(ids[index-1]||ids[index+1]))return
    const ref=selected||platformCode('k501',ids[index-1],ids[index+1],key)
    return ref==='2'?turn.alternate:turn
  }
  if(index&&ids[index-1]!==turn.previous)return
  if(index<ids.length-1&&ids[index+1]!==turn.next)return
  if(index&&index<ids.length-1&&turn.length)return
  if(turn.second&&(selected||platformCode(ids[index],ids[index-1],ids[index+1],key))==='2')return turn.second
  return turn
}

// The two clockwise running tracks diverge west of the Turmberg stop.
// Leave space between the decision point and the physical switch so the
// leading bogie and pantograph remain on a common approach.
export function loopOptions(id,loop){
  const pair=terminals[id]
  if(!loop||!pair?.second)return
  const ref=loop===pair.second?'2':'1'
  const other=loop===pair?pair.second:pair
  let distance=0
  for(let i=1;i<loop.arrive.length;i++){
    const node=loop.arrive[i]
    distance+=dist(loop.arrive[i-1],node)
    if(other.arrive.some(p=>dist(p,node)<.04))return {refs:['1','2'],ref,entry:Math.round(distance)+21}
  }
}

// On lines 1, 8 and 18, the return journey around the Turmberg circuit
// serves Karl-Weysser-Straße only on the way back to Schlossplatz.
export function returnPath(ids,key){
  const other=schedule.returns?.[key]
  if(other){
    const regular=schedule.lines[key]
    const same=seq=>ids.length===seq.length&&ids.every((id,i)=>seq[i]===id)
    if(same(regular))return other.slice()
    if(same(other))return regular.slice()
  }
  const back=ids.slice().reverse()
  for(let i=0;i<back.length;i++){
    if(back[i]!=='k18')continue
    if(back[i-1]==='k19'&&back[i-2]==='k17'){
      back.splice(i-1,1)
      i--
    }
    if(back[i+1]==='k17')back.splice(i+1,0,'k19')
  }
  if(back[0]==='k19'&&back[1]==='k18')back.splice(1,0,'k17')
  if(back.at(-2)==='k17'&&back.at(-1)==='k19')back.splice(-1,0,'k18')
  return back
}

// Offer the short turn before the alignment splits. It is only valid
// when approaching from the side that feeds this one-way loop.
export function shortTurn(ids,i,pos){
  const loop=shortLoops[ids[i]]
  if(!loop||ids[i-1]!==loop.previous||!ids[i+1])return
  const options=[{id:ids[i+1],name:schedule.stops[ids[i+1]][0],yaw:0,side:'Geradeaus'},
    {id:'loop',name:'Wendeschleife',yaw:.65}]
  return {kind:'loop',stationIndex:i,pos:pos-loop.join-95,title:schedule.stops[ids[i]][0],
    options,index:0,target:options[0].name}
}

export function secondPlatform(stop){
  if(!stop.loop?.length)return
  return {...stop,counterpart:true,platformCode:stop.oppositeCode,oppositeCode:stop.platformCode,
    pos:stop.pos+(stop.index?1:-1)*stop.loop.length}
}

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function terminalPaths(ids,paths,key,patterns=[],selected={}){
  for(const [index] of ids.entries()){
    const turn=terminalAt(ids,index,patterns[index]||key,selected[index])
    if(!turn)continue
    if(index)paths[index-1]=attach(paths[index-1].slice().reverse(),turn.arrive,turn.join).reverse()
    if(index<ids.length-1)paths[index]=attach(paths[index],turn.leave,turn.join)
  }
  return paths
}

function attach(path,arm,join){
    const merged=arm.slice()
    // Leave room to blend a surveyed running rail into the two-track
    // alignment, even where an OSM way is a single 200 m straight.
    let length=0
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],span=dist(a,b)
      if(length<join+30&&length+span>=join+30){
        const t=(join+30-length)/span
        merged.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
      }
      length+=span
      if(length>=join+34||i===path.length-1)merged.push(b)
    }
    return merged
}

// The car at the back of a newly started trip still occupies the approach.
// Continue along the same surveyed curve on the other side of the stop.
export function terminalTail(stop,dir){
  if(!stop.loop)return
  const {arrive,leave,link}=stop.loop
  return dir<0?[...link.slice().reverse().slice(1),...arrive.slice(1)]:
    [...link.slice(1),...leave.slice(1)]
}

export function runningSpan(id,arriving,turn=terminals[id]){
  const p=arriving?turn.arrive:turn.leave
  let d=0
  for(let i=1;i<p.length;i++)d+=dist(p[i-1],p[i])
  return Math.round(d)
}

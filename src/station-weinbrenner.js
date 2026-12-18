const eastFork=[
  [[-1442.22,-215.42],[-1438.93,-220.63],[-1435.86,-224.05],[-1432.45,-226.99],
   [-1427.78,-229.42],[-1422.49,-231.1],[-1415.82,-232],[-1411.14,-231.77],[-1402.13,-229.26]],
  [[-1440.26,-216.28],[-1437.21,-219.75],[-1433.42,-223.09],[-1429.42,-225.7],
   [-1423.16,-228],[-1415.36,-228.95],[-1410.86,-228.61],[-1402.22,-226.03]]
]
const curveStart=[-1444.73,-210.48]
const curveEnd=[[-1486.83,-125.84],[-1494.5,-109.93],[-1496.99,-103.33],
  [-1499.52,-95.85],[-1503.15,-80.56]]
const northPoints=[-1504.24,-73.43],southPoints=[-1508.79,-56.79]

// The KVV stop area covers four different sets of platforms. The short
// bypass joins the two south-eastern arms without using the main crossing.
// The OSM way shared by stops 9 and 10 runs between two low waiting areas.
export function weinbrennerPaths(prev,next,connect){
  const has=k=>prev===k||next===k
  if(has('k507')&&has('k604')){
    const south=next==='k604'
    const at=south?[-1465.47,-169.09]:[-1449.87,-199.88]
    const mid=[-1458.59,-182.26]
    const eastern=eastFork[south?0:1]
    const western=south?[[-1506.3,-66.01],southPoints,[-1512.26,-14.99]]:
      [northPoints,[-1508.76,-14.82]]
    connect('k507',[at,...(south?[[-1464.69,-170.65],mid,[-1450.27,-199.06]]:[]),
      curveStart,...eastern],([x])=>x>-1398)
    connect('k604',[at,...(south?[]:[[-1450.27,-199.06],mid,[-1464.69,-170.65]]),
      [-1468.08,-163.85],...curveEnd,...western],([,z])=>z>0)
  }else if(has('k505')||(!prev||!next)&&has('k602')){
    // The short journeys of lines 9 and 19 serve the western platforms
    // even when starting or terminating on their way from Lessingstraße.
    const west=next==='k505'||!next&&prev!=='k505'
    const at=west?[-1611.5,-270.54]:[-1565.9,-271.88]
    connect('k505',[at],([x])=>x<-1630)
    connect('k602',[at,[-1532,-272.84],[-1522.4,-273.44],[-1518,-274.1],[-1513,-275.45],
      [-1509.9,-276.82],[-1507.3,-278.65],[-1504.34,-281.4],[-1501.7,-284.76],
      [-1498.6,-289],[-1495.53,-296.6],[-1493.8,-300.7]],([,z])=>z<-321)
    connect('k507',[at,[-1532,-272.84],[-1515.21,-271.92],[-1502.44,-270.34],[-1490.9,-267.17],
      [-1474,-260]],([x])=>x>-1463)
    connect('k604',[at,[-1530,-270],[-1515,-268],[-1508,-263],[-1502,-253],[-1501,-237]],([,z])=>z>-220)
  }else if(has('k604')){
    const south=next==='k604'
    const at=south?[-1498.87,-196.47]:[-1500.0,-231.3]
    connect('k604',[at],([,z])=>z>-193)
    connect('k602',[at,[-1500.9,-269.74],[-1495.7,-295.1]],([,z])=>z<-325)
  }else if(has('k507')){
    const west=prev==='k507'
    const at=west?[-1468.2,-257.55]:[-1435.53,-242.89]
    connect('k507',[at],([x])=>x>-1431)
    connect('k602',[at,[-1474.05,-260],[-1485.68,-268.27],[-1491.7,-277.54],
      [-1494,-287],[-1493.8,-296.6]],([,z])=>z<-325)
  }
}

export function fitWeinbrenner(stop,ids,x,z,gap){
  const k=stop.pos+600
  if(stop.single){
    // Prevent the intervening switches from creating a phantom track
    // less than a metre away from the single running rail in the curve.
    const [a,b]=curveEnd[0],[c,e]=curveStart
    for(let d=-163;d<=163;d++){
      const i=k+d
      if(x[i]<-1504||x[i]>-1440||z[i]>-80||z[i]<-217)continue
      gap[i]=0
      const t=Math.max(0,Math.min(1,(z[i]+215)/15,(-115-z[i])/15))
      const w=t*t*(3-2*t)
      const straight=a+(c-a)*(z[i]-b)/(e-b)
      x[i]+=w*(straight-x[i])
    }
    return
  }
  if(!['7','8'].includes(stop.platformCode)&&
    ![ids[stop.index-1],ids[stop.index+1]].includes('k507'))return
  // Keep the paired approach straight past the low platforms, where the
  // surveyed ways otherwise weave before joining the Lessingstraße tracks.
  for(let d=-240;d<=240;d++){
    const i=k+d
    if(z[i]<-272)continue
    const v=-259.93+.449*(x[i]+1473.74)-z[i]
    if(Math.abs(v)>8)continue
    const t=Math.max(0,Math.min(1,(x[i]+1487)/12,(-1375-x[i])/20))
    if(!t)continue
    const u=Math.min(1,(8-Math.abs(v))/2)
    const w=t*t*(3-2*t)*u*u*(3-2*u)
    z[i]+=w*v
    gap[i]+=w*(2.98-gap[i])
  }
}

// OSM ways 165380404 and 404384683 carry construction tags. Their
// centre-lines are still available, even though the background rail graph
// currently stops beside the two temporary platforms in Gartenstraße.
export function weinbrennerLinks(track,stop,current){
  if(stop.background||stop.counterpart)return current
  const ref=stop.platformCode,links=current?.links.slice()||[]
  const east=ref==='7'||ref==='8',south=ref==='3'||ref==='4'
  const upper=ref==='7'||ref==='9'?1:2
  for(const [i,curve] of eastFork.entries()){
    const points=east?[curveStart,...curve]:
      i?[[-1437.35,-241.79],[-1415.82,-232],curve.at(-1)]:
        [[-1433.9,-243.4],curve.at(-1)]
    const b=east||stop.single?(i?3-upper:upper):null
    links.push({points,b,flags:east?undefined:[true,false]})
  }
  if(stop.single){
    // Complete the two through rails beside the single-track branch.
    const west=ref==='9'?1:2
    links.push({points:[[-1503.02,-133.89],[-1504.94,-108.19],[-1506.87,-82.49],southPoints],b:west},
      {points:[[-1499.82,-129.99],[-1502.18,-100.25],[-1503.87,-77.94],northPoints],b:3-west})
  }else if(south){
    links.push({points:[...curveEnd,northPoints],b:ref==='3'?2:1})
  }
  return {track,stop,base:track.frame(stop.pos),links,pair:{running:1}}
}

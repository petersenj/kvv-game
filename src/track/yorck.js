// Yorckstraße, from the Kaiserallee turnout to Blücherstraße. OSM running
// rails 3/2 form the outer pair on northbound services. A tram continuing
// along Kaiserallee stays on 1, between the other two tracks.
// Columns: chain from the stop, east, south, full track-centre spacing.
const branch=[
  [-136,-1516.75,-847.52,3.74],
  [-110.38,-1542.28,-849.66,3.74],
  [-105.28,-1547.36,-850.18,4.03],
  [-100.12,-1552.48,-850.81,4.53],
  [-90.09,-1562.40,-852.21,5.86],
  [-79.99,-1572.39,-853.74,7.44],
  [-69.97,-1582.29,-855.26,8.99],
  [-60.41,-1591.79,-856.36,9.79],
  [-55.68,-1596.50,-856.82,10.02],
  [-.68,-1651.33,-861.24,9.63],
  [34.34,-1686.22,-864.09,9.45],
  [39.47,-1691.34,-864.58,9.57],
  [44.75,-1696.56,-865.34,9.62],
  [50.64,-1702.27,-866.76,9.52],
  [56.25,-1707.42,-869,9.57],
  [62.45,-1712.39,-872.70,9.10],
  [68.29,-1716.08,-877.22,8.55],
  [74.25,-1718.82,-882.52,7.43],
  [79.55,-1720.09,-887.67,6.39],
  [85.03,-1720.61,-893.13,5.23],
  [90.18,-1720.64,-898.27,4.41],
  [95.27,-1720.56,-903.36,3.73],
  [100.46,-1720.39,-908.55,3.29],
  [140.46,-1717.48,-948.44,3.23]
]

// The two westbound tracks split at the second survey section, well
// before the turn towards Blücherstraße at the far end of the platforms.
const [chain,east]=branch[1]
export const yorckPoint=Math.round(chain)
export const approachesYorckPoint=prev=>prev==='mu'||prev==='k40'

export function yorckTurn(service,stop){
  const prev=service.stops[stop.index-1]?.id,next=service.stops[stop.index+1]?.id
  if(next==='k1101'||!next&&stop.platformCode==='3')return 1
  if(prev==='k1101'||!prev&&stop.oppositeCode==='3')return -1
  return 0
}

function crossSection(d){
  let j=1
  while(j<branch.length-1&&branch[j][0]<d)j++
  const a=branch[j-1],b=branch[j],t=(d-a[0])/(b[0]-a[0])
  return [1,2,3].map(i=>a[i]+t*(b[i]-a[i]))
}

function throughSection(u){
  const north=u< -1542.14?-851.52+(u+1542.14)*.07699:-851.52+(u+1542.14)*.0829
  const south=u< -1596.21?-851.77+(u+1596.21)*.08408:
    u< -1542.28?-847.78+(u+1542.28)*.07398:-847.78+(u+1542.28)*.0842
  return [u,(north+south)*.5,(south-north)*.9969]
}

// Restore the surveyed fork after line smoothing and rerouting. Blending
// the old and new paths here would steer between tracks for the first 40 m.
export function fitYorckPoint(service,x,z,gap,from=-Infinity){
  for(const stop of service.stops){
    if(stop.id!=='k41'||!approachesYorckPoint(service.ids[stop.index-1]))continue
    const turn=yorckTurn(service,stop)===1
    // Both paths share the approach. Fade back to the full length line
    // beyond the 42 m reroute transition, without moving the tram.
    for(let d=-26;d<=58;d++){
      const s=stop.pos+yorckPoint+d
      if(s<from)continue
      const i=600+s
      const p=turn&&d>0?crossSection(chain+d):throughSection(east-.9969*d)
      const t=Math.min(1,(26+d)/20,(58-d)/16),w=t*t*(3-2*t)
      x[i]+=(p[0]-x[i])*w
      z[i]+=(p[1]-z[i])*w
      gap[i]+=(p[2]-gap[i])*w
    }
  }
}

export function fitYorck(service,x,z,gap,bed){
  for(const stop of service.stops){
    if(stop.id!=='k41')continue
    const dir=yorckTurn(service,stop)
    if(!dir){
      // East of the platforms the closer branch changes on either side of
      // the switch. Keep a through tram on 1, all the way to the tongue.
      for(let d=-158;d<=158;d++){
        const i=600+stop.pos+d,u=x[i]
        if(u< -1669||u> -1510)continue
        const [,mid,spacing]=throughSection(u)
        if(Math.abs(mid-z[i])>4)continue
        const t=Math.min(1,(u+1669)/21,(-1510-u)/21),w=t*t*(3-2*t)
        z[i]+=(mid-z[i])*w
        gap[i]+=(spacing-gap[i])*w
      }
      continue
    }
    for(let d=-136;d<=140;d++){
      const i=600+stop.pos+dir*d
      const p=crossSection(d)
      if(Math.hypot(x[i]-p[0],z[i]-p[1])>19)continue
      // Counter the inward shift on the 28 m curve from the three passes
      // of the alignment smoother. Leave the straight platforms untouched.
      if(d>29&&d<105){
        const a=crossSection(d-8),b=crossSection(d+8)
        for(let k=0;k<2;k++)p[k]+=.52*(2*p[k]-a[k]-b[k])
      }
      const t=Math.max(0,Math.min(1,(136+d)/23,(140-d)/37))
      const w=t*t*(3-2*t)
      x[i]+=(p[0]-x[i])*w
      z[i]+=(p[1]-z[i])*w
      gap[i]+=(p[2]-gap[i])*w
      if(d>=-56&&d<=39)bed[i]=9
    }
  }
}

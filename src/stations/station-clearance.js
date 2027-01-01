// Survey buildings replaced by detailed local models of the same structures.
// Coordinates are LoD2 bounding-box centres in the same grid as city.js.
// Preserve the full hall of Albtalbahnhof and the lift at Hagsfeld Bahnhof.
const shelters=[
  [12,1930.47,-445.92], // go, public transport shelter 322658528
  [12,4182.8,189.7], // k10
  [12,-4162.73,-3065.39], // k105
  [12,-4507.61,-3587.34], // k107
  [12,4750.24,359.14], // k11
  [12,358.78,2087.38], // k1206, shelter 1388621883
  [12,373.04,2495.9], // k1207, roof 1387186902
  [12,434.6,4273.53], // k1210, shelter 1254842457
  [12,-1642.52,-2331.39], // k1104, opposite canopies at platforms 35778585/88
  [12,-1629.98,-2302.72], // k1104
  [12,-1563.13,-3307.01], // k1106
  [12,5814.84,405.8], // k18, former 9 m shell over shelter 1408923607
  [12,-4178.56,450.91], // k204
  [12,-4405.97,767.86], // k205
  [12,-4605.25,1104.18], // k206
  [2,-4605.26,1104.2], // k206
  [12,-4796.55,1555.7], // k209
  [12,-3851.5,-3034.12], // k237
  [12,-3489.41,-3636.36], // k239
  [12,-3686.62,-3870.84], // k240
  [12,1440.24,-609.11], // k3, Durlacher Tor south, shelter 6386135870
  [12,3579.37,-4609.59], // k3012
  [12,4603.84,-4391.12], // k3013
  [12,-4832.04,-235.09], // k304, roof 622039799 and shelter 11580341762
  [12,-5540.8,-151.59], // k306
  [12,-7535.27,421.72], // k308
  [12,2763.62,-878.25], // k310
  [12,4086.93,-2679.26], // k3102
  [12,-3997.62,-452.09], // k315
  [12,2277.14,-1134.43], // k402
  [12,3661.32,-2437.17], // k405
  [12,3649.02,-2439.5], // k405, roof 323310148
  [12,3630.57,-2888.53], // k406, shelter 452893067
  [12,3194.2,-3136.55], // k407
  [12,-1661.15,-853.0], // k41
  [12,-1631.69,-850.86], // k41
  [12,-1667.61,-870.29], // k41, both shelters on the new third platform
  [12,-1638.69,-867.99], // k41
  [12,-673.69,930.92], // k5003
  [12,-3725.46,-1390.67], // k501, west shelter 290228828
  [12,-2296.8,-308.37], // k504
  [12,-3206.2,-1138.36], // k58, waiting bay behind track 3
  [12,-1494.78,-226.2], // k603
  [12,-1493.71,-203.45], // k603
  [12,-1608.8,-274.97], // k603
  [12,-1454.35,-256.47], // k603, shelter 645924836
  [12,-1517.84,157.25], // k604
  [12,-1609.21,481.54], // k605, replacement for OSM waiting shelter 1153737901
  [12,-2165.99,1167.48], // k607
  [12,-284.13,-151.63], // k61
  [4,-196.0,-245.89], // k61
  [4,-206.97,-245.85], // k61
  [12,-2219.48,2321.05], // k611, shared bus / tram waiting area at stop 2
  [12,-297.47,147.31], // k62
  [12,2450.19,-666.92], // k626
  [12,-869.13,-25.91], // k64, public transport shelter 1102422284
  [12,-917.76,470.17], // k65
  [12,2467.77,-291.67], // k7
  [12,2488.84,-285.51], // k7
  [12,2535.91,-271.67], // k7
  [12,2561.53,-263.84], // k7
  [12,2410.87,-380.17], // k7
  [12,-803.59,-3101.55], // k7009
  [3,857.93,-585.92], // k80, Brückenhaus with the elevated passage and platform stairs
  [12,860.09,-535.73], // k80
  [4,295.33,-240.85], // k71
  [4,306.18,-240.77], // k71
  [12,400.85,-47.26], // k72, two overlapping canopy shells
  [12,885.06,-225.77], // k85
  [12,885.28,-192.67], // k85
  [12,3161.64,-87.81], // k9
  [3,4647.88,2450.73], // k4492, shot tower drawn by buildShotTower
  [12,-261.96,977.79], // k91
  [12,-997.49,-884.98], // mu
  [12,-1106.64,-809.31], // mu
]
const tiles=new Map()
for(const item of shelters){
  const [,x,z]=item
  const key=Math.floor(x/192)*65536+Math.floor(z/192)
  if(!tiles.has(key))tiles.set(key,[])
  tiles.get(key).push(item)
}

// The survey puts the low roof over the bicycles east of Albtalbahnhof (OSM
// way 543289294) on 9 m posts. Lower it to the height of the usual roofs.
export const lowerRoof=({style,x,z})=>style===12&&Math.abs(x+166.7)<.025&&Math.abs(z-1113.48)<.025?6.2:0

export const tramBuildingTile=(ix,iz)=>tiles.has(ix*65536+iz)||ix===-1&&iz===5
export function suppressTramBuilding({ix,iz,style,x,z}){
  return tiles.get(ix*65536+iz)?.some(([type,u,v])=>
    type===style&&Math.abs(u-x)<.025&&Math.abs(v-z)<.025)??false
}

// These OSM polygons have amenity=shelter, shelter_type=public_transport.
// Match both corners and height before replacing a closed footprint with glass.
const covered=new Map([
  // Ettlingen Erbprinz, one shelter on each platform.
  [1*65536+36,[[368.75,6931.55,376.5,6938.45],[379.8,6955.45,386.5,6961.35]]],
  [26*65536-32,[[5073.7,-5988.6,5079.15,-5978.95],[5047.15,-5957.15,5053.1,-5947.55]]],
  [28*65536-36,[[5379.3,-6777.15,5382.85,-6766.9]]],
  [30*65536-61,[[5788.1,-11688.15,5790.95,-11678.6]]]
])
export function suppressTramFootprint(ix,iz,height,coords){
  if(height!==3||coords.length>12)return false
  const areas=covered.get(ix*65536+iz)
  if(!areas)return false
  let x=Infinity,z=Infinity,u=-Infinity,v=-Infinity
  for(let i=0;i<coords.length;i+=2){
    x=Math.min(x,coords[i]);u=Math.max(u,coords[i])
    z=Math.min(z,coords[i+1]);v=Math.max(v,coords[i+1])
  }
  const bounds=[x+ix*192,z+iz*192,u+ix*192,v+iz*192]
  return areas.some(area=>bounds.every((n,i)=>Math.abs(area[i]-n)<.025))
}

// Intersect the sampled local cross-sections with the nearby facade edges.
// Keep the boarding lip fixed. Taper only the pavement behind it and leave
// room at corners for the straight faces between consecutive vertices.
export function frontageWidth(track,stop,walls,dir,single,edge,width,minZ,maxZ,offset){
  if(!walls)return
  const start=Math.floor(minZ)-9,count=(Math.ceil(maxZ)+9-start)*2+1
  const values=new Float64Array(count).fill(width)
  let changed=false
  for(let i=0;i<count;i++){
    const s=stop.pos-(start+i*.5),f=track.frame(s)
    const gap=offset?offset(stop.pos-s):dir===1||single?0:2*(f.offset??track.railOffset(s))
    for(const [x,z,u,v] of walls){
      const dx=u-x,dz=v-z
      const den=dx*f.b-dz*f.c
      if(Math.abs(den)<.001)continue
      const t=((z-f.z)*f.c-(x-f.x)*f.b)/den
      if(t<0||t>1)continue
      const lateral=((x+t*dx-f.x)*f.c+(z+t*dz-f.z)*f.b+gap)*dir
      if(lateral<0||lateral>=edge+width+.25)continue
      values[i]=Math.min(values[i],lateral-edge-.25)
      changed=true
    }
  }
  if(!changed)return
  for(let i=1;i<count;i++)values[i]=Math.min(values[i],values[i-1]+.154)
  for(let i=count-2;i>=0;i--)values[i]=Math.min(values[i],values[i+1]+.154)
  return z=>{
    const f=Math.max(0,Math.min(count-1.0001,(z-start)*2))
    const i=Math.floor(f)
    return values[i]+(values[i+1]-values[i])*(f-i)
  }
}

// Line 2 from Zündhütle to Gritznerstraße. OSM has the crossings and some of
// the lawn. The remaining track lay in ballast throughout, where the aerial
// photo shows grass between the kerbs. Each point starts a stretch with the
// given surface: lawn, paved between the two kerbs of a mapped crossing, or 0
// for the surface from OSM.
// Read from the aerial photo DOP20, LGL Baden-Württemberg, dl-de/by-2-0.
const G=4096,P=16
const axis=[
  [4493.5,2315.8,P],[4489.9,2313.3,G],[4485.5,2310.1,P],[4479.2,2305,G],[4475.6,2301.4,G],[4471.8,2296.6,G],[4468.4,2291.5,G],
  [4465.1,2285.2,P],[4458.4,2268.5,G],[4454.5,2259.3,G],[4450.5,2251.5,0],[4444.7,2242.3,0],[4435.1,2229.7,0],
  [4339.4,2110.2,G],[4317.6,2084.2,G],[4296.3,2061.8,G],[4275.6,2041.5,G],[4255.2,2022.4,G],[4240.3,2009.1,G],
  [4227.2,1998.4,P],[4218.8,1992.1,0],[4204.1,1981.8,0],[4188.9,1972.3,0],[4171.5,1962.6,0],[4147.6,1950.2,0],
  [4120.6,1937.2,0],[4051.8,1907.5,0],[4032.8,1898.2,0],[4020.7,1891.1,0],[4009.9,1883.8,0],[3999.6,1875.7,0],
  [3989.8,1867,0],[3982.7,1859.9,0],[3975.3,1851.6,0],[3969,1843.8,0],[3963.1,1835.6,0],[3957.6,1827.2,0],
  [3952,1817.7,0],[3946.9,1807.8,0],[3942.8,1798.6,0],[3939.2,1789.2,0],[3935.8,1778.7,0],[3933.2,1768.9,0],
  [3931.1,1759.1,0],[3928.2,1739.2,0],[3926.2,1711.7,G],[3925.9,1705.7,P],[3925.7,1701.7,G],[3925.5,1697.7,P],
  [3925.4,1694.7,G],[3922.9,1644.8,G],[3920.6,1586.9,G],[3920.3,1567.8,G],[3921,1552.8,G],[3922.2,1541.8,G],
  [3924.2,1528.9,G],[3944.6,1414.8,G],[3947.5,1394.1,G],[3952,1353.4,G],[3953.6,1343.5,G],[3955.6,1334.7,P],
  [3958.4,1326.1,P],[3961.5,1318.8,G],[3967.3,1308.6,G],[3973.7,1300,G],[3981.8,1291.5,G],[3990.9,1284,G],
  [4005.6,1274,G],[4077.2,1228.2,G],[4095.9,1216.7,G],[4108.1,1210,G],[4117,1205.8,G],[4126.2,1202.1,G],
  [4135.6,1199.1,G],[4145.2,1196.6,G],[4160.8,1194,G],[4197.6,1190.2,G],[4207.5,1188.5,G],[4217.3,1186.1,G],
  [4227.9,1182.8,G],[4237.3,1179.2,G],[4247.4,1174.4,G],[4256.2,1169.5,G],[4269.5,1160.4,G],[4283.3,1148.7,G],
  [4294.3,1138.4,G],[4338.2,1094.7,G],[4346.3,1087.3,G],[4353.2,1081.7,G],[4362,1075.3,G],[4371.1,1069.3,G],
  [4410.8,1046.1,G],[4427.8,1035.4,P],[4439.3,1027.3,G],[4459.5,1010.8,G],[4481.7,990.4,G],[4501.3,970.3,G],
  [4520.3,948.3,P],[4531.6,934.2,G],[4545.6,914.6,G],[4559.4,892.5,G],[4572.4,868.7,G],[4583.1,846,P],[4591,827.6,G],
  [4632.3,728.8,G],[4641.5,707.9,P],[4648.1,695.8,P],[4656.8,682.6,G],[4666.1,671.1,G],[4683.4,653.2,G],
  [4690.8,645,G],[4699.6,634.1,G],[4709.8,620.4,G],[4721.4,602.9,G],[4776.7,513.7,P],[4783.7,501.6,G],
  [4807.9,462.7,P],[4812.2,456,G],[4824.5,436.5,0]
]
const reach=4.2
const spans=axis.slice(1).map(([u,v],i)=>{
  const [x,z,surface]=axis[i],len=Math.hypot(u-x,v-z)
  return {x,z,dx:(u-x)/len,dz:(v-z)/len,len,surface}
})
const box=[0,1].flatMap(i=>{
  const all=axis.map(p=>p[i])
  return [Math.min(...all)-reach,Math.max(...all)+reach]
})
// The middle line of the lawn, where the ground beside the rails is grass too.
export const lawnSpans=spans.filter(s=>s.surface===G)
export const onWolfartsweierLine=(x,z)=>x>box[0]&&x<box[1]&&z>box[2]&&z<box[3]

// The surface at a point on one of the two tracks, 0 where OSM decides.
export function wolfartsweierSurface(x,z){
  if(!onWolfartsweierLine(x,z))return 0
  let best=reach,surface=0
  for(const s of spans){
    const u=x-s.x,v=z-s.z,t=Math.max(0,Math.min(s.len,u*s.dx+v*s.dz))
    const d=Math.hypot(u-t*s.dx,v-t*s.dz)
    if(d<best){best=d;surface=s.surface}
  }
  return surface
}

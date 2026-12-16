import {streetJunctionLegs} from './street-junctions.js'
import {weinbrennerPaths} from './station-weinbrenner.js'
import {grashofPlatform} from './platform-codes.js'
import {plazaTrack,plazaLegs} from './plaza-survey.js'
import {islands,islandPath} from './island-stops.js'
import {albtalLegs} from './albtal.js'
// Locations with different platform groups on different arms of a junction.
// Coordinates are local metre offsets from OSM track and platform geometry.
// Keep one stop id in the passenger graph and choose the matching alignment
// only after the actual route through the junction is known.
export function refinePaths(ids,original,key,selected,patterns=[]){
  const paths=original.map(edge=>edge.points)
  function adjust(i,neighbor,start,test,backwards=ids[i-1]===neighbor){
    if(!backwards && ids[i+1]!==neighbor)return
    const n=backwards?i-1:i
    const out=backwards?paths[n].slice().reverse():paths[n]
    let j=out.findIndex(test)
    if(j<0)j=out.length-1
    const next=[...start,...out.slice(j)]
    paths[n]=backwards?next.reverse():next
  }
  for(const [i,id] of ids.entries()){
    const neighbors=[ids[i-1],ids[i+1]]
    const has=k=>neighbors.includes(k)
    const connect=(other,points,test)=>adjust(i,other,points,test)
    streetJunctionLegs(ids,i,patterns[i]||key,selected[i],connect)
    if(islands[id]){
      const [inbound,outbound]=islandPath(islands[id],paths[i-1],paths[i])
      if(inbound)paths[i-1]=inbound
      if(outbound)paths[i]=outbound
    }
    if(id==='08121:24'&&(ids[i+1]==='08121:31002'||['08121:55','08121:1123'].includes(ids[i-1]))){
      // One shared platform at Hafenmarktpassage. On the northbound run
      // put the opposite cab 38 m farther along the same surveyed track.
      const north=[60218.4,-15335.0]
      connect('08121:31002',[north],([,z])=>z<-15335)
      for(const to of ['08121:55','08121:1123'])connect(to,[north,[60212.16,-15297.44]],([,z])=>z>-15297)
    }
    if(id==='k89')plazaLegs(plazaTrack(ids,i,key,selected[i]),connect)
    if(id==='k1201'){
      albtalLegs(ids,i,connect)
      const north=id=>id==='k89'||id==='k91'
      const [inbound,outbound]=neighbors
      if(inbound&&outbound&&north(inbound)===north(outbound)){
        // A custom trip returning on the same side of the hall changes
        // cabs here. The other end of the train is 37 m down the platform.
        // Build the outward leg even when both neighbours have the same ID.
        const from=north(inbound)?'k6017':'k89'
        const south=inbound==='k1206'||outbound==='k1206'?'k1206':outbound
        albtalLegs([from,id,south],1,(name,p,filter)=>{
          if(name===outbound)adjust(i,name,p,filter,false)
        })
      }
    }
    if(id==='mu'){
      const north=grashofPlatform(ids[i-1],ids[i+1],patterns[i]||key)
      const at=north?[-1002.77,-880.45]:[-1100.32,-814.84]
      const east=north?[at,[-1005.74,-842],[-1005.34,-833.36],[-1003.7,-826.28],[-1000.27,-820.61],[-995.05,-815.27],[-988.53,-811.73],[-979.91,-809.8]]:[at,[-1044.2,-810.58],[-1008,-809.02],[-980,-808.42]]
      const west=north?[at,[-1005.74,-842],[-1006.89,-835],[-1009.64,-826.57],[-1014.76,-819.97],[-1020.79,-815.19],[-1029.8,-812.48],[-1044.2,-811.42]]:[at]
      connect('k7003',[at],([x,z])=>z<-912)
      for(const to of ['eu','k37w','k38'])connect(to,east,([x])=>x>-975)
      for(const to of ['k40','k41'])connect(to,west,([x])=>x<-1110)
    }
    if(id==='k603')weinbrennerPaths(...neighbors,connect)
    if(id==='k1101'){
      // The western pair joins the southern arm only. A trip from the
      // north has to reverse south of the points to reach this pair.
      if(has('k521')&&has('k1103')){
        const at=[-1695.54,-1273]
        connect('k1103',[at,[-1691.2,-1323.2],[-1689.9,-1349]],([x,z])=>z<-1364)
        connect('k521',[at,[-1695.1,-1300],[-1695.7,-1311],[-1699,-1320.7],[-1705.9,-1328],[-1716,-1332.54]],([x])=>x<-1730)
      }else if(has('k521')){
        const at=[-1739.1,-1334]
        connect('k521',[at],([x])=>x<-1746)
        for(const to of ['k41','k44'])connect(to,[at,[-1716,-1332.54],[-1705.9,-1328],[-1699,-1320.7],[-1695.7,-1311],[-1695.1,-1300]],([x,z])=>z>-1270)
      }else{
        const at=[-1688.3,-1389.4]
        connect('k1103',[at],([x,z])=>z<-1407)
        for(const to of ['k41','k44'])connect(to,[at,[-1692.22,-1331.1]],([x,z])=>z>-1270)
      }
    }
    if(id==='k3'){
      // Durlacher Tor has two separate overground platform pairs. The
      // eastern continuation alongside the ramp is south of the fork.
      const along=has('go')
      const at=along?[1454.6,-601.3]:[1454.9,-663.1]
      const west=along?[at,[1411.8,-613.4],[1393,-618.2],[1376,-621.3]]:[at,[1410.3,-637.5],[1397,-632.3],[1381,-627.7]]
      const south=along?[at,[1411.8,-613.4],[1396,-615.6],[1386,-614.2],[1376.9,-610.9]]:[at,[1410.3,-637.5],[1396,-630.1],[1381,-622.4]]
      connect('go',[at],([x])=>x>1498)
      connect('k401',[at],([x])=>x>1496)
      connect('k80',west,([x])=>x<1362)
      connect('k85',south,([x])=>x<1362)
    }
    if(id==='k85'){
      if(has('k71')){
        const at=[791.66,-276.14]
        connect('k71',[at],([x])=>x<771)
        connect('k80',[at,[843.23,-284.04],[858.39,-291.17],[868.24,-302.18],[872.12,-315.11]],([x,z])=>z<-330)
        for(const to of ['k622','k3'])connect(to,[at,[843.23,-284.04],[886.51,-291.43]],([x])=>x>897)
        for(const to of ['k72','k83','k621'])connect(to,[at,[843.23,-284.04],[855.1,-283.2],[865.8,-278.6],[872.1,-270.7],[875.5,-261.6],[877.4,-251]],([x,z])=>z>-225)
      }else if(has('k72')||has('k83')||has('k621')){
        const at=[878.08,-203.56]
        for(const to of ['k72','k83','k621'])connect(to,[at],([x,z])=>z>-176)
        connect('k80',[at,[877.4,-251],[877.5,-285],[875.21,-307]],([x,z])=>z<-324)
        for(const to of ['k622','k3'])connect(to,[at,[878.5,-253],[880.3,-264.1],[884.3,-275.7],[891.2,-284.7],[900,-290.1]],([x])=>x>903)
      }
    }
    // Remove a short survey spur where the old Rastatt alignment doubles back.
    if(id==='08216:1844'&&has('08216:31994')){
      connect('08216:31994',[[-13540.5,15762.38],[-13560,15809.3],[-13576.2,15860.9]],([x,z],j)=>j>8&&z>15879)
    }
    if((patterns[i]||key)==='S7 Baden-Baden'){
      if(id==='08216:1844'&&ids[i+1]==='08211:35110'){
        connect('08211:35110',[
          [-13540.5,15762.38],[-13639.26,17353.04],[-13643.74,18455.17],
          [-13657.53,19562.87],[-13728.41,20111.88],[-14070.44,21156.74]
        ],([,z])=>z>21156)
      }
      if(id==='08211:35110'){
        if(ids[i+1]==='08211:1847'){
          connect('08211:1847',[
            [-14070.44,21156.74],[-14458.77,21888.47],[-14716.03,22372.68],
            [-15092.35,23041.33],[-15204.27,23229.8],[-15422.86,23544.97]
          ],([,z])=>z>23544)
        }
        if(ids[i+1]==='08216:1844'){
          connect('08216:1844',[
            [-14070.44,21156.74],[-13724.42,20112.67],[-13639.26,17353.04],
            [-13540.5,15762.38]
          ],([,z])=>z<15763)
        }
      }
      if(id==='08211:1847'&&has('08211:35110')){
        connect('08211:35110',[
          [-15422.86,23544.97],[-15204.27,23229.8],[-15092.35,23041.33],
          [-14712.43,22374.63],[-14070.44,21156.74]
        ],([,z])=>z<21157)
      }
    }
  }
  return paths
}

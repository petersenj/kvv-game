import { alignedSurvey,hasRegionalPlatforms,doorRelease,platformSide,sections } from '../stations/regional/regional-platforms-data.js'
import { coupledVehicle,doorCentersFor,regionalVehicle,shortVehicle,vehicleLength } from '../vehicles/vehicle-layout.js'
import { stationProfiles } from '../stations/tram/station-profile.js'
import { toPlan } from '../stations/hbf/plaza-survey.js'
import { plazaSections } from '../stations/hbf/plaza-platforms.js'
import { bayBounds,bayCoupledOffset } from '../stations/tunnel/station-tunnel-plan.js'
import signalData from '../data/rail-signals-data.json' with {type:'json'}
import { surfaceStopPositions,tramGroundBoard,tramStopBoards,tunnelStopPositions } from '../data/tram-stop-boards.js'

// Durations in simulation seconds, shared by the driver, passengers and sound.
export const doorDuration = 1.15
export const dwell = 3.5
export const stopZone=7
export const earlyStop=15
export const stopBoardLead=2.21
const s1Boards=new Set(['k1103','k1104','k1105','k1106','k1110','k1111','k1114','k1115',
  '08215:1124','08215:1120','08215:1122','08215:1123','08215:1131','08215:1132',
  '08215:1133','08215:1151','08215:1152','08215:1153','08215:1154','08215:1155',
  '08215:1156','08215:1157'])
// Regional platforms of the Alb valley line from Dammerstock to Ettlingen Stadt.
const albBoards=['k1206','k1207','k1208','k1209','k1210','08215:1220','08215:1221','08215:1223','08215:1231']
const reviewedBoards=new Set([
  'go','k3','du','kr','ka','py','et','ko','eu','mu','k13',
  'k7003','k5','k8','k12','k7009','k40','k602','k89','k91','k98','k1201','au',
  '08121:31002','08121:31001','08121:31003','08121:31004','08121:31501',
  'k231','k3102','k233','k3301','k3013','08215:1902','08215:1903',
  '08215:32030','08215:32031','08215:1906','08215:32033','08215:32704','08215:32743',
  '08215:33079','08215:32052','08215:32296',
  'k3012','k411','k3017','k409','k408','k407','k406','k405','k404','k403','k402','k401',
  'k203','k204','k205','k206','k209','08215:210','08215:212','08215:213',
  '08215:214','08215:215','08215:217','08215:218','08215:219','08215:220',
  '08215:1500','08215:1501',
  'k37','k37w','k61','k61e','k62','k62w','k63',
  'k80','k83','k84','k85','k71','k621','k622','k623','k624',
  'k41','k1101','k521','k522','k523','k524','k525','k237','k238','k239','k240','k7','k7n',
  'k9','k10','k11','k16','k17','k18','k19',...s1Boards,...albBoards])

// Each pair is a reviewed approach; null means that length needs an estimate.
// For byVehicle pairs, single and coupled represent NF and 2S respectively.
// With bySection, single is the 34 cm (a) half and coupled the 55 cm (b) half
// of one long platform; the platform of the service decides, not the vehicle.
// The IDs are mapped OSM nodes, not inferred positions.
const surveyedBoards={
  'au':[{single:12529534380,coupled:7683568908,byVehicle:true},
    {single:12529534379,coupled:7683568910,byVehicle:true}],
  'k98':[{single:1633042846,coupled:1633042846},{single:1633042885,coupled:1633042885}],
  'k89':[{single:655291808,coupled:655291808},{single:655291807,coupled:655291807},
    {single:11256026271,coupled:11256026271},{single:3506003053,coupled:3506003053}],
  'k91':[{single:25033878,coupled:25033878,marks:[3016662818]},
    {single:660327501,coupled:660327501,marks:[14521796401]}],
  'k1201':[{single:3476862570,coupled:3476862567},{single:13026610780,coupled:13026610780},
    {single:4573739629,coupled:13026610778},{single:13026610779,coupled:13026610779}],
  'go':[{single:3547526591,coupled:3547526694,byVehicle:true},
    {single:4109319608,coupled:13263987748,byVehicle:true}],
  'k3':[{single:13263981899,coupled:13263981899},
    {single:8781009489,coupled:8781009489},
    {single:11255985334,coupled:11255985334},
    {single:31263270,coupled:31263270}],
  'du':[{single:3234308897,coupled:3234308899,byVehicle:true},
    {single:402621777,coupled:10265764875,byVehicle:true}],
  'kr':[{single:12529534374,coupled:9332240335,byVehicle:true},
    {single:9332240334,coupled:12529534373,byVehicle:true}],
  'ka':[{single:9458813662,coupled:3234308913,byVehicle:true},
    {single:9458813716,coupled:9332104960,byVehicle:true}],
  'py':[{single:2640942878,coupled:12529534370,byVehicle:true},
    {single:12529534369,coupled:9332104958,byVehicle:true},
    {single:null,coupled:9332104959,byVehicle:true,bay:true}],
  'et':[{single:10309544062,coupled:12529534366,byVehicle:true},
    {single:12529534365,coupled:10309544063,byVehicle:true}],
  'ko':[{single:9348363487,coupled:12529534371,byVehicle:true},
    {single:9348363488,coupled:12529534372,byVehicle:true}],
  'eu':[{single:10075788813,coupled:3234308919,byVehicle:true},
    {single:9933781958,coupled:5083348340,byVehicle:true}],
  'mu':[{single:12971882152,coupled:1627140145,north:true},
    {single:4066395754,coupled:4066395754,north:true},
    {single:3170124330,coupled:2287858756,byVehicle:true,bySection:true},
    {single:1637996711,coupled:2287858751,byVehicle:true,bySection:true}],
  'k7':[{single:11255774184,coupled:1135823845,byVehicle:true,bySection:true},
    {single:4210719696,coupled:11255778574,byVehicle:true,bySection:true}],
  'k7n':[{single:3665155931,coupled:3665155931},{single:11255774183,coupled:11255774183}],
  'k9':[{single:1744171523,coupled:7611727396,byVehicle:true},
    {single:21596341,coupled:7611727395,byVehicle:true}],
  'k10':[{single:6635610378,coupled:11755390224,byVehicle:true},
    {single:6635610379,coupled:6635610382,byVehicle:true}],
  'k11':[{single:11286263457,coupled:11286263457},{single:2992282219,coupled:null}],
  'k16':[{single:13723285687,coupled:13723285686},{single:1717702175,coupled:1717702175}],
  'k17':[{single:1447726312,coupled:1447726312},{single:1447726306,coupled:1447726306}],
  'k18':[{single:11255988870,coupled:11255988870},{single:11255988871,coupled:11255988871}],
  'k19':[{single:31100886,coupled:31100886}],
  'k7003':[{single:12971882177,coupled:12971882177},
    {single:12971882179,coupled:12971882178,shortPairUsesSingle:true}],
  'k5':[{single:12972087002,coupled:12972087002},{single:12972087003,coupled:12972087003}],
  'k8':[{single:12972087004,coupled:12972087004},{single:12972087005,coupled:12972087006}],
  'k12':[{single:12972087007,coupled:12972087007},{single:12972087008,coupled:12972087008}],
  'k3012':[{single:1690153847,coupled:1690153847},{single:14540070379,coupled:14540070379}],
  'k411':[{single:1690128097,coupled:1690128097},{single:1690847765,coupled:1690847765}],
  'k3017':[{single:1690128068,coupled:1690128068},{single:1690847745,coupled:1690847745}],
  'k409':[{single:1690128093,coupled:1690128093},{single:1690441749,coupled:1690441749},
    {single:1690441763,coupled:1690441763}],
  'k403':[{single:4158143059,coupled:4158143060},{single:29947691,coupled:29947691}],
  'k402':[{single:6129245923,coupled:6129245923},{single:1480008139,coupled:1480008139}],
  'k401':[{single:1144940824,coupled:1144940824},{single:31263712,coupled:31263712}],
  'k7009':[{single:12972087009,coupled:12972087009},{single:12972087010,coupled:12972087010}],
  'k63':[{single:3526802128,coupled:3526802128},{single:1600680321,coupled:1600680321}],
  'k62':[{single:1587601553,coupled:1587601553},{single:1587601550,coupled:4109294629}],
  'k62w':[{single:1585160306,coupled:6070492285},{single:1585160200,coupled:1585160200}],
  'k61':[{single:2552588542,coupled:2552588542},{single:2702674060,coupled:2702674060}],
  'k61e':[{single:9332286108,coupled:12529534375,byVehicle:true},
    {single:9332286107,coupled:9332286107,byVehicle:true}],
  'k37':[{single:1787493456,coupled:1787493456},{single:1124168178,coupled:1124168178}],
  'k37w':[{single:3181300893,coupled:3181300893},{single:13456677352,coupled:13456677352}],
  'k80':[{single:9335649093,coupled:9335649092},{single:9335649094,coupled:9335649094}],
  'k83':[{single:1633043184,coupled:1633043184},{single:2023224149,coupled:2023224149}],
  'k84':[{single:3625848415,coupled:3625848415},{single:3977833859,coupled:3977827952},
    {single:14341958826,coupled:14341958826}],
  'k85':[{single:2509332322,coupled:2509332322},{single:2509332326,coupled:2509332326},
    {single:9332297059,coupled:12529534377,byVehicle:true},{single:6775697760,coupled:12529534378,byVehicle:true}],
  'k71':[{single:11288510992,coupled:11288510995,byVehicle:true},
    {single:11288510993,coupled:11288510994,byVehicle:true}],
  'k622':[{single:13343024421,coupled:3506705355},{single:13343024433,coupled:13343024433}],
  'k623':[{single:3656667193,coupled:3656667193},{single:13343024424,coupled:13343024426}],
  'k621':[{single:6179799541,coupled:6179799551},{single:12695208457,coupled:12695208457}],
  'k624':[{single:5211213680,coupled:5211213680},{single:13343024434,coupled:13343024434}],
  'k1206':[{single:3991814961,coupled:null},{single:3089036894,coupled:3089036894}],
  'k1207':[{single:1122039505,coupled:1122039505},{single:1835258108,coupled:12841617107}],
  'k1208':[{single:1636970361,coupled:9740180115},{single:12837237494,coupled:12837237494}],
  'k1209':[{single:3991814960,coupled:3991814959}],
  'k1210':[{single:4538450454,coupled:1636969600},{single:5198651863,coupled:5198651863}],
  '08215:1220':[{single:12966318857,coupled:12966318858},{single:12966318856,coupled:12966318856}],
  '08215:1221':[{single:null,coupled:12989515199}],
  '08215:1223':[{single:3991762768,coupled:3991762768},{single:3991762775,coupled:3991762778}],
  '08215:1231':[{single:12971445753,coupled:3991760538},{single:12971453142,coupled:12971453142}],
  'k41':[{single:30030050,coupled:12529534387,byVehicle:true},
    {single:1637997552,coupled:12529534386,byVehicle:true},
    {single:1637997565,coupled:1637997565}],
  'k1101':[{single:6301905053,coupled:6301905053},{single:6301905052,coupled:6301905052},
    {single:1744240422,coupled:6302002979},{single:6302002981,coupled:6302002981}],
  'k521':[{single:6301905057,coupled:6301905057},{single:6301905056,coupled:6301905056}],
  'k522':[{single:6301826865,coupled:6301826865},{single:6301826864,coupled:6301826864}],
  'k523':[{single:6301826867,coupled:6301826867},{single:6301816244,coupled:6301816244}],
  'k524':[{single:6301816252,coupled:6301816252},{single:6301816251,coupled:6301816251}],
  'k525':[{single:6301816263,coupled:6301816263},{single:6301816262,coupled:6301816262}],
  'k237':[{single:8176988996,coupled:8176988996},{single:8176988997,coupled:8176988997}],
  'k238':[{single:8176988998,coupled:8176988998},{single:8176988999,coupled:8176988999}],
  'k239':[{single:8174262322,coupled:8174262322},{single:8174262321,coupled:8174262321}],
  'k240':[{single:7600180592,coupled:7600180592}],
  'k1103':[{single:null,coupled:6302002975}],
  'k1104':[{single:5200824950,coupled:5200824950}],
  'k1105':[{single:5200824951,coupled:5200824951}],
  'k1110':[{single:4433086059,coupled:4433086059}],
  'k1111':[{single:12909787926,coupled:12909787926},{single:12909787912,coupled:12909787912}],
  'k1114':[{single:12922888992,coupled:12922888992},{single:12922888994,coupled:12922888994}],
  'k1115':[{single:12927976094,coupled:12927976094},{single:4434071429,coupled:5200884119}],
  '08215:1124':[{single:12985787615,coupled:12985800758}],
  '08215:1120':[{single:12966941155,coupled:1656875634},{single:5109192552,coupled:5109192552}],
  '08215:1122':[{single:5109192563,coupled:5109192563},{single:12966870963,coupled:12966870962}],
  '08215:1123':[{single:5109192572,coupled:5109192572},{single:12974152621,coupled:12974152620}],
  '08215:1131':[{single:12987893975,coupled:12987893974},{single:5109192580,coupled:5109192581}],
  '08215:1132':[{single:12988012092,coupled:12988012092},{single:12988012099,coupled:12988012099}],
  '08215:1133':[{single:4580140310,coupled:4580140310},{single:12809499468,coupled:12988135161}],
  '08215:1151':[{single:12966255613,coupled:12966255620,extra:[9463461838]},
    {single:12966255618,coupled:12966255618}],
  '08215:1152':[{single:12971443003,coupled:12971443002},{single:12966252586,coupled:12966252586}],
  '08215:1154':[{single:3516724890,coupled:2029712196}],
  '08215:1155':[{single:12964773894,coupled:12964773894},{single:1656976639,coupled:12964773898}],
  '08215:1157':[{single:662432420,coupled:662432420}],
  'k231':[{single:3559404009,coupled:3559404009},{single:4109319616,coupled:4109319616}],
  'k3102':[{single:13081636780,coupled:13081636780},
    {single:3220574468,coupled:13194407404,extra:[13081641644]}],
  'k3301':[{single:12656282643,coupled:12656282642}],
  'k3013':[{single:5182171606,coupled:5182171606},{single:11255627584,coupled:11255627584}],
  '08215:1902':[{single:12974386477,coupled:12974386477},{single:12974386476,coupled:12974386476}],
  '08215:32033':[{single:11255740839,coupled:11255740839}],
  '08215:32704':[{single:null,coupled:3522517945},{single:11255452891,coupled:11255452891}],
  '08215:219':[{single:14088302330,coupled:14088302330}]
}
// The mapped tracks here lie up to 2 m from the smoothed tram tracks.
const wideMatch=new Set(['go','mu','k7','k7n'])
const surveyedIds=new Set(Object.values(surveyedBoards).flatMap(groups=>
  groups.flatMap(({single,coupled,extra=[],marks=[]})=>[single,coupled,...extra,...marks])).filter(Boolean))
const surveyedSites=new Map([...signalData.items,...tramStopBoards,...tunnelStopPositions,...surfaceStopPositions]
  .filter(row=>surveyedIds.has(row[0])).map(row=>[row[0],row]))
const sourceCache=new WeakMap()
// Switching to the Sprint reuses the Track but changes which H board applies.
const singleBoards=new WeakMap(),coupledBoards=new WeakMap(),regionalBoards=new WeakMap(),lowFloorBoards=new WeakMap()

export function platformSignalZ(profile){
  return profile.signOnly?null:profile.signalZ??profile.minZ+1.18
}

function sourcePosition(track,stop,id,opposing=false,bothDirections=false,reach=0){
  if(!id)return null
  const row=surveyedSites.get(id)
  if(!row)throw Error('Missing reviewed stop-board source '+id)
  const [,x,z,angle,,,kind]=row
  const c=Math.cos(angle/10000),b=Math.sin(angle/10000)
  let best=Infinity,at=0
  for(let d=-125;d<=125;d++){
    const f=track.frame(stop.pos+d)
    const alignment=(f.c*c+f.b*b)*(opposing?-1:1)
    if((bothDirections?Math.abs(alignment):alignment)<.95)continue
    const distance=Math.hypot(f.x-x/100,f.z-z/100)
    if(distance<best){best=distance;at=d}
  }
  if(best>(reach||(opposing?5:wideMatch.has(stop.id)?2.3:1.5)))return null
  const f=track.frame(stop.pos+at)
  at+=(x/100-f.x)*f.b-(z/100-f.z)*f.c
  return {id,kind,ref:row[7]||'',flags:row[8]||0,offset:at-(kind==='position'?0:stopBoardLead)}
}

// Flat markings lie on every track of the stop, so each is located relative to
// the running rail with its own lateral offset, including a third track.
function groundPositions(track,stop,groups){
  const marks=[]
  for(const {single,coupled,byVehicle,marks:other=[]} of groups)for(const id of new Set([single,coupled,...other])){
    const row=surveyedSites.get(id)
    if(row?.[6]!=='position')continue
    const [,x,z,angle]=row,c=Math.cos(angle/10000),b=Math.sin(angle/10000)
    let best=Infinity,at=0
    for(let d=-125;d<=125;d++){
      const f=track.frame(stop.pos+d)
      if(Math.abs(f.c*c+f.b*b)<.95)continue
      const distance=Math.hypot(f.x-x/100,f.z-z/100)
      if(distance<best){best=distance;at=d}
    }
    if(best>12)continue
    let f=track.frame(stop.pos+at)
    at+=(x/100-f.x)*f.b-(z/100-f.z)*f.c
    f=track.frame(stop.pos+at)
    const lateral=(x/100-f.x)*f.c+(z/100-f.z)*f.b
    // Centre the marking on the simulated rail where that is close by.
    const reach=wideMatch.has(stop.id)?2:1
    const rail=[0,-2*f.offset].filter(d=>Math.abs(d-lateral)<reach)
      .sort((a,b)=>Math.abs(a-lateral)-Math.abs(b-lateral))[0]
    marks.push({id,offset:at,lateral:rail??lateral,yaw:f.c*c+f.b*b<0?Math.PI:0,
      text:row[7]||(byVehicle?id===single?'NF':'2S':single===coupled?'H':'H 1')})
  }
  return marks
}

export function stopBoardSources(track,stop){
  const all=surveyedBoards[stop.id]
  if(!all||track.route.rail||stop.technical||stop.virtual)return null
  const groups=all.filter(group=>!!group.bay===!!stop.bay&&(stop.id!=='mu'||!!group.north===!!stop.north))
  let cache=sourceCache.get(track)
  if(!cache)sourceCache.set(track,cache=new Map())
  if(cache.has(stop))return cache.get(stop)
  let result=null
  for(const group of groups){
    const single=sourcePosition(track,stop,group.single,false,group.bay)
    const coupled=group.single===group.coupled?single:sourcePosition(track,stop,group.coupled,false,group.bay)
    if(!single&&!coupled)continue
    const extra=(group.extra||[]).map(id=>sourcePosition(track,stop,id)).filter(Boolean)
    result={single,coupled,byVehicle:!!group.byVehicle,bySection:!!group.bySection,shortPairUsesSingle:!!group.shortPairUsesSingle,
      sites:[single,coupled,...extra].filter(Boolean)}
    const groundIds=[...new Set(groups.flatMap(({single,coupled,extra=[]})=>[single,coupled,...extra]))]
      .filter(id=>surveyedSites.get(id)?.[8]&tramGroundBoard)
    if(groundIds.length)result.oppositeGround=groundIds.map(id=>sourcePosition(track,stop,id,true)).filter(Boolean)
    if(stop.surface)result.ground=groundPositions(track,stop,groups)
    else if(single?.kind==='position'&&coupled?.kind==='position'){
      const other=groups.find(candidate=>candidate!==group)
      result.opposite={single:sourcePosition(track,stop,other.single,true),
        coupled:sourcePosition(track,stop,other.coupled,true)}
    }
    break
  }
  cache.set(stop,result)
  return result
}

// Where the boarding edge ends ahead of the train, relative to the stop.
function platformEnd(track,stop){
  const station=alignedSurvey(track,stop),side=platformSide(track,stop)
  for(let d=90;d>-20;d-=.25){
    if(sections(track.frame(stop.pos+d),station).some(q=>q.side===side&&q.edge>=1.15&&q.edge<2.6))return d
  }
  return null
}

export function estimatedBoardOffset(track,stop,profile){
  const active=profile||stationProfiles(track,stop,regionalVehicle(track.route)).active
  if(stop.id==='08215:1231'){
    // Boards are only mapped at track 1 of Ettlingen Stadt. They probably apply
    // to track 2 as well. On tracks 3 and 4 trains of any length stop at the far
    // end of the platform. None of this is verified on site, so these tracks
    // keep the design of an estimated board.
    if(stop.railRef==='2')for(const {single,coupled} of surveyedBoards[stop.id]){
      const level=sourcePosition(track,stop,coupledVehicle(track.route)?coupled:single,false,false,10)
      if(level)return level.offset
    }
    const end=platformEnd(track,stop)
    if(end!=null)return end-stopBoardLead
  }
  if(hasRegionalPlatforms(stop))return -active.minZ-2
  const signal=platformSignalZ(active)
  return signal===null?-active.minZ-2:-signal-stopBoardLead
}

export function stopBoardOffset(track,stop,profile){
  if(!reviewedBoards.has(stop.id)||track.route.rail&&(s1Boards.has(stop.id)||albBoards.includes(stop.id))||stop.technical||stop.virtual)return null
  const sources=stopBoardSources(track,stop)
  if(stop.bay){
    // The bay has one mapped position, used by low-floor trams as well. Its
    // offset depends on the vehicle length, which changes on the same Track
    // when switching to the Sprint, so it stays out of the caches below.
    const offset=sources?.coupled?.offset
    if(offset==null)return null
    const length=vehicleLength(track.route),leaving=stop.index===0
    // A coupled train needs the whole bay platform. It draws up to the buffer
    // instead of the mapped position, with its rear at the entrance board.
    return coupledVehicle(track.route)?bayCoupledOffset(leaving,length):offset+(leaving?length:0)
  }
  const coupled=sources?.bySection?/b$/i.test(stop.platformCode):
    sources?.byVehicle?!track.route.sprint&&regionalVehicle(track.route):
    coupledVehicle(track.route)&&!(sources?.shortPairUsesSingle&&shortVehicle(track.route))
  const boardCache=sources?.byVehicle?(coupled?regionalBoards:lowFloorBoards):(coupled?coupledBoards:singleBoards)
  let cache=boardCache.get(track)
  if(!cache)boardCache.set(track,cache=new Map())
  if(!cache.has(stop)){
    const offset=(coupled?sources?.coupled:sources?.single)?.offset
    cache.set(stop,offset??estimatedBoardOffset(track,stop,profile))
  }
  return cache.get(stop)
}
export function stopTarget(track,stop){
  return track ? stop.pos+(stopBoardOffset(track,stop)??0) : stop.pos
}

const platformRanges=new WeakMap()
const sillHalfWidth=.62

// Keep the normal tolerance even on short platforms with selective release.
// Only extend it where the entire train's doorways fit on the boarding face.
function platformRange(track,stop){
  const centers=doorCentersFor(track.route)
  if(!hasRegionalPlatforms(stop)&&stop.id!=='k89'){
    const {active}=stationProfiles(track,stop,regionalVehicle(track.route))
    const {signOnly}=active,{minZ,maxZ}=active.boarding||active
    if(signOnly)return null
    return {start:stop.pos-maxZ+centers.at(-1)+sillHalfWidth,
      end:stop.pos-minZ+centers[0]-sillHalfWidth}
  }
  // Surveyed platforms and the forecourt follow the curved track. Find the
  // connected range on each side of the board once, down to a centimetre.
  const target=stopTarget(track,stop),side=platformSide(track,stop),all=(1<<centers.length)-1
  const fits=pos=>releaseAt(track,stop,pos,centers,side)===all
  function limit(dir){
    let pos=target+dir*stopZone
    if(!fits(pos))return pos
    for(let step=4;step>.005;step/=2){
      while(pos+dir*step>=track.begin&&pos+dir*step<=track.finish&&fits(pos+dir*step))pos+=dir*step
    }
    return pos
  }
  return {start:limit(-1),end:limit(1)}
}

function extensionAt(track,stop,pos){
  if(!track?.route||!stop||stop.technical||stop.virtual||stop.bay||stop.loop||stop.turnback)return null
  const {stops,turnaround}=track.route,i=stop.index
  if(turnaround&&i===stops.length-1)return null
  // Station lookups can visit the whole route. Ignore neighbouring stops
  // before requesting a profile or measuring a surveyed platform.
  const start=stops[i-1]?(stops[i-1].pos+stop.pos)/2:-Infinity
  const end=stops[i+1]?(stops[i+1].pos+stop.pos)/2:Infinity
  if(pos<start||pos>end)return null
  let cache=platformRanges.get(track)
  if(!cache||cache.route!==track.route)platformRanges.set(track,cache={route:track.route,ranges:new WeakMap()})
  if(!cache.ranges.has(stop)){
    const range=platformRange(track,stop)
    cache.ranges.set(stop,range&&{start:Math.max(start,range.start),end:Math.min(end,range.end)})
  }
  const range=cache.ranges.get(stop)
  return range&&pos>=range.start&&pos<=range.end?range:null
}

// Measure from the board to the usable end on the side where the train stopped.
export function stopTolerance(track,stop,pos,free){
  const target=stopTarget(track,stop),early=pos<target
  const base=early&&free&&!stop.technical?earlyStop:stopZone
  const range=extensionAt(track,stop,pos)
  if(!range)return base
  return Math.max(base,early?target-range.start:range.end-target)
}

export function atStopBoard(stop,pos,free,track){
  if(!stop||stop.virtual)return false
  const remaining=stopTarget(track,stop)-pos
  return remaining>=-stopZone&&remaining<=(free&&!stop.technical?earlyStop:stopZone)
}

export function atPlatform(stop,pos,free,track){
  return atStopBoard(stop,pos,free,track)||!!extensionAt(track,stop,pos)
}

export function pastPlatform(track,stop,pos){
  if(!stop)return false
  const target=stopTarget(track,stop)
  return pos>target+stopZone&&!extensionAt(track,stop,pos)
}

// The rear unit can extend past a street platform even at a perfect stop.
// Use the same boarding face as the renderer, with both edges of each sill
// inside the platform. Surveyed rail stations already test their polygons.
export function releaseAt(track,stop,pos,centers,side){
  if(hasRegionalPlatforms(stop)||stop.virtual||stop.technical)
    return doorRelease(track,stop,pos,centers,side)
  let onPlatform
  if(stop.id==='k89'){
    const rows=plazaSections(stop.railRef)
    onPlatform=z=>{
      const f=track.frame(pos-z)
      const [u]=toPlan([f.x,f.z])
      return u>=rows[0][0]&&u<=rows.at(-1)[0]
    }
  }else{
    const face=stop.bay?bayBounds(stop.index>0?1:-1):stationProfiles(track,stop,regionalVehicle(track.route)).active
    const {signOnly}=face,{minZ,maxZ}=face.boarding||face
    // The pavement goes on past both ends of a kerbside stop.
    onPlatform=z=>signOnly||z+stop.pos-pos>=minZ&&z+stop.pos-pos<=maxZ
  }
  let mask=0
  for(const [i,d] of centers.entries())if(onPlatform(d-sillHalfWidth)&&onPlatform(d+sillHalfWidth))mask|=1<<i
  return mask
}

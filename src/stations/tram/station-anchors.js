// The common route node often marks a crossing or the centre of a stop.
// Place the cab about 17 m ahead of the surveyed platform centre, leaving
// already aligned approaches intact. These are simulator offsets measured
// along the original rail polyline in metres, not published stopping marks.
// Sources are the boarding faces in station-data.js (OSM contributors) and
// the rebuilt Waldstadt stops in station-dimensions.js. The latter replaced
// the short staggered stops on the old side of the pedestrian crossings.
//
// [neighbours on side A, neighbours on side B, A -> B, B -> A].
// The first neighbour on a side is the continuation at a short working.
const marks={
  k17:[['k18','k19'],'k16',13,20],
  k16:['k17',['k11','k4499'],14,20],
  k7003:['mu','k5',0,41],
  k5:['k7003','k8',30,0],
  k8:['k5','k12',0,44],
  k4496:['k4492','k4493',33,0],
  k4493:['k4496','k4494',37,0],
  k4495:['k4494','k4497',0,38],
  k4497:['k4495','k4499',-40,-49],
  k4499:['k4497',['k11','k16','k798'],13,20],
  k5003:['k91','k6218',39,0],
  k6218:['k5003','k65',45,0],
  k37:[['k61','k61e'],'k37w',17,17],
  k37w:[['k37','k510'],['mu','k38'],15,15],
  k521:['k1101','k522',24,32],
  k522:['k521','k523',24,12],
  k523:['k522','k524',-13,-14],
  k524:['k523','k525',19,17],
  k525:['k524','k237',24,0],
  k237:['k525','k238',15,18],
  k238:['k237','k239',17,16],
  k239:['k238','k240',13,21],
  k313:['k314','k310',12,22],
  k310:['k313',['k402s','k626'],19,14],
  k401:['k402','k3',16,18],
  k63:['k91','k62',11,22],
  // The mapped stop positions, ahead of the points north of either platform.
  k62:['k63',['k61','k62w','k510'],16.5,11],
  k61:[['k62','k62w'],['k37','k61e'],39.7,33.8],
  k315:['k201','k302',16,16],
  k302:['k315','k303',16,11],
  k303:['k302','k304',14,14],
  k306:['k305','k309',-11,-16],
  k3017:['k411','k409',-31,-31],
  k408:['k409','k407',17,17],
  k407:['k408','k406',17,17],
  k406:['k407','k405',17,17],
  k405:['k406','k404',10,24],
  k404:[['k405','k231'],'k403',17,17],
  k71:['k85','k61e',0,41],
  k602:['k40','k603',18,21],
  k607:['k606','k608',0,33],
  k608:['k607','k609',32,0],
  k609:['k608','k610',-23,-21],
  k623:['k624','k622',37,0],
  '08215:1156':['08215:1157','08215:1155',24,9],
  '08215:1154':['08215:1155','08215:1153',15,19],
  '08215:1153':['08215:1154','08215:1152',25,9],
  k1105:['k1106','k1104',0,29],
  k1103:['k1101','k1104',-22,-8],
  '08215:32052':['08215:32296','08215:33079',24,0],
  '08215:32743':['08215:33079','08215:32704',39,0],
  '08215:32033':['08215:32704','08215:1906',34,0],
  '08215:1906':['08215:32033','08215:32031',0,40],
  '08215:32031':['08215:1906','08215:32030',18,16],
  k3301:['k3013','k233',0,31],
  k233:['k3301','k3102',-29,-25],
  k3102:['k233','k231',0,27],
  k203:['k201','k204',0,32],
  k204:['k203','k205',-37,-19],
  k205:['k204','k206',16,17],
  k206:['k205','k209',19,16],
  k209:['k206','08215:210',22,11],
  '08215:213':['08215:212','08215:214',31,0],
  '08215:214':['08215:213','08215:215',19,16],
  '08215:217':['08215:215','08215:218',51,59],
  '08215:218':['08215:217','08215:219',0,28],
  '08215:219':['08215:218','08215:220',24,7],
  '08215:220':['08215:219','08215:1500',27,6],
  '08121:137':['08121:1114','08121:55',23,0],
  '08121:55':['08121:137',['08121:1123','08121:23','08121:24'],20,14],
  '08121:3032':['08121:1123','08121:3033',19,15],
  '08121:3033':['08121:3032','08121:173',28,0],
  k106:['k107','k105',36,0],
  k104:['k105','k103',0,-22],
  k103:['k104','k101',34,0],
  k72:['k510',['k85','k621','k83'],11,0],
}

const member=(group,id)=>Array.isArray(group)?group.includes(id):group===id
const first=group=>Array.isArray(group)?group[0]:group

// For these curved approaches a straight extension would put the rear
// bogie up to 11 metres off the rail when a service starts at the stop.
// The missing arm is used for the vehicle footprint only, never for routing.
const curved=new Set(['k17','k37w','k302','k303','k62','k72','k204','k209','k608','k1103',
  'k3017','k4495','k4496','k4497','k4499','08215:1153','08215:1154','08215:1906',
  '08215:217','08215:219'])

export function tramContinuation(id,neighbour,key){
  if(!curved.has(id))return
  if(id==='k62'&&neighbour==='k63'){
    if(key==='E Gleis 88')return 'k510'
    if(key?.split(' ')[0]==='17')return 'k62w'
  }
  const [a,b]=marks[id]
  return member(a,neighbour)?first(b):member(b,neighbour)?first(a):undefined
}

export function tramAnchor(id,prev,next,key){
  const mark=marks[id]
  if(!mark||prev===next)return null
  const [a,b,towardsB,towardsA]=mark
  const forward=(!prev||member(a,prev))&&(!next||member(b,next))
  const reverse=(!prev||member(b,prev))&&(!next||member(a,next))
  // A turnback or a new leg with no confirmed approach keeps its node.
  if(!forward&&!reverse)return null
  const offset=forward?towardsB:towardsA
  if(!offset)return null
  const other=offset>0?next||tramContinuation(id,prev,key)||first(forward?b:a):
    prev||tramContinuation(id,next,key)||first(forward?a:b)
  return {offset,other}
}

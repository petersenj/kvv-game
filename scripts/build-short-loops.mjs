// Derive short-turn paths from the same OSM graph as the playable switches.
// Signed edges follow the December survey in src/data/sidetracks-data.json.
// Each row identifies the approach, join distance, two train-front marks
// (local metres), and the ordered switch settings. Validate every turn and
// both platforms so a new graph cannot silently redirect a service.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {getRailGraph} from '../src/network/sidetracks-graph.js'
import {alignment,sample} from '../src/track/alignment.js'
const routes={
  k802:['k10',185,[4720,101],[4668,129],
    [-4692,4697,4698,4699,-4678,4675,4676,4677,8441,-8442,-8440,-4703,-4702,-4701,4700,-4685,-4684,-4683,4686]],
  '08215:1133':['08215:1132',185,[490,-10849],[463,-10821],
    [-717,714,715,716,720,721,722,723,724,725,-727,728,-713,-712,-711,717]],
  '08215:1235':['08215:1231',185,[1182,7403],[1156,7393],
    [4054,-4046,-4045,-4044,4047,-1247,1248,1249,1250,1251,1252,1253,-6915,6916,6917,6918,-3963,3964,3965,3966]],
  '08215:32033':['08215:1906',185,[5121,-7739],[5160,-7737],
    [-1712,-1711,-1710,1721,1722,1723,1724,1725,1726,1727,13419,-2525,2522,2523,2524,6673,-13418,-6682,-6681,-6680,-6679,-6678,-6677,-6676,6683,6684,6685]],
  k1115:['k1114',185,[-662,-5508],[-688,-5491],
    [-10353,-10352,-10351,10358,-10863,-10862,-10861,10860,-10362,-10350,-10349,-10348,-313,-312,-311]],
  k206:['k205',185,[-4632,1144],[-4617,1114],
    [513,514,515,516,517,518,519,520,521,-496,-495,-494,493,11406,-6085,-537,-536,-535,522,523,524,525,526,527,528,529,530]],
  k3013:['k3301',185,[4601,-4383],[4596,-4343],
    [5757,5758,5759,5766,5767,5768,-5750,5751,-5762,-5761,-5760,5763,-5765,-5764,-5756,-862,859,860,861,-1538,-1537,-1536]],
  k306:['k305',185,[-5510,-153],[-5537,-157],
    [-10670,-10669,-10668,10671,-10654,-10653,-10652,-10651,-10650,-10649,-10648,-10647,-10646,-10645,-10644,10655,10663,10664,10665,10666,10667]],
  k403:['k402',185,[2990.8,-1531.9],[2958.53,-1508.6],
    [-5851,-5850,-5849,-5848,-5847,5844,5845,5846,-1919,-1918,-1917,-1916,-1915,-1914,-1913,-1281,1282,1283,1284,1285,1286]],
  k409:['k408',185,[3643.7,-3718.6],[3586,-3712],
    [-10267,-10266,-10265,10270,10271,10272,-10218,-10217,-10216,-10208,-10207,-10206,-268,-267,-266,-265,-264]]
}
// Mühlburger Tor has low platforms (1a, 2a) and high ones (1b, 2b) on the
// same rails. Both start their turn on the ring at Kaiserplatz.
const ring=[9717,9718,9719,-12056,12057,-9703,9704,-11439,-11438,-5511,-5510,-5509,-5508,-5507,5512,-12605,-12604,-12603,
  -12602,-12601,-9694,9693,9699,12606,12607,12608,12609,12610,-5524,5519,5520,5521,5522,5523,11444,11445,11446,-12635,
  12636,-12058,12059,-9724,-9723,-9722]
routes.mu=['k41',135,[-1079.5,-811.4],[-1120.2,-817.8],ring]
routes['mu/high']=['k41',135,[-1162.3,-817.6],[-1201.9,-824.2],ring]
// The platforms in Kaiserallee lie west of the common station centre.
const centres={mu:[-1100.32,-814.84]}
const g=getRailGraph(),result={}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
for(const [key,[previous,join,arrival,departure,steps]] of Object.entries(routes)){
  const [id,variant]=key.split('/')
  const path=[]
  for(const [i,n] of steps.entries()){
    if(i){
      const last=steps[i-1]
      assert(g.options(Math.abs(last),last<0).some(o=>o.id===Math.abs(n)&&o.reverse===(n<0)),id+' switch '+last+' → '+n)
    }
    const p=g.edges[Math.abs(n)].points
    path.push(...(n<0?p.slice().reverse():p).slice(i?1:0))
  }
  const chain=[0]
  for(let i=1;i<path.length;i++)chain.push(chain[i-1]+dist(path[i-1],path[i]))
  const project=(point,lo=0,hi=path.length-1)=>{
    const hit=g.project({points:path.slice(lo,hi+1),chain:chain.slice(lo,hi+1)},...point)
    assert(hit.distance<12,id+' offset '+hit.distance)
    return hit.s
  }
  const line=alignment(id,previous)
  const at=sample(line,join+(centres[id]?g.project(line,...centres[id]).s:0))
  const start=project(at,0,g.edges[Math.abs(steps[0])].points.length-1)
  const end=project(at,path.length-g.edges[Math.abs(steps.at(-1))].points.length)
  const mid=chain.findIndex(s=>s>=(start+end)/2)
  const a=project(arrival,0,mid),b=project(departure,mid)
  assert(start<a&&a+80<b&&b<end,id+' markers')
  function section(from,to){
    return [sample({points:path,chain},from),...path.filter((_,i)=>chain[i]>from+.01&&chain[i]<to-.01),
      sample({points:path,chain},to)].map(p=>p.map(x=>+x.toFixed(2)))
  }
  const link=section(a,b)
  const turn={previous,next:previous,join,arrive:section(start,a).reverse(),leave:section(b,end),link,length:+(b-a).toFixed(3)}
  if(variant)result[id][variant]=turn
  else result[id]=turn
  console.log(key,turn.length)
}
// Lines 3 and 4 reach the same loop from Schillerstraße.
result.mu.also=['k40']
await writeFile(new URL('../src/data/short-loops.json',import.meta.url),JSON.stringify(result)+'\n')

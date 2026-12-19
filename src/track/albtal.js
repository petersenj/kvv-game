// Cross-sections of OSM running rails 1–4 at Karlsruhe Albtalbahnhof.
// The two pairs split north of the station. The Alb valley pair curves
// towards Dammerstock while the western pair meets the DB approaches.
const survey=[
  [1015,-171.14,-166.62,-171.14,-166.62],
  [1025,-172.56,-168.47,-172.18,-168.14],
  [1035,-175.56,-171.17,-172.07,-168.05],
  [1045,-179.26,-175.12,-171.51,-167.58],
  [1055,-181.88,-178.26,-171.23,-167.64],
  [1065,-183.48,-179.67,-172.41,-168.77],
  [1075,-185.07,-181.08,-173.74,-170.24],
  [1085,-186.66,-182.47,-175.08,-171.73],
  [1095,-187.96,-184.06,-176.23,-173.21],
  [1105,-189.26,-185.70,-176.94,-174.31],
  [1115,-190.60,-187.32,-177.12,-174.29],
  [1125,-192.23,-188.74,-175.95,-172.87],
  [1135,-193.80,-190.27,-173.87,-170.40],
  [1145,-195.19,-191.75,-169.89,-166.36],
  [1155,-196.49,-193.25,-165.02,-161.47],
  [1165,-198.30,-194.74,-159.59,-156.10]
]
export function albtalPair(ids,i){
  const south=ids[i-1]==='k89'||ids[i-1]==='k91'||(!ids[i-1]&&ids[i+1]!=='k89'&&ids[i+1]!=='k91')
  const east=ids[i-1]==='k1206'||ids[i+1]==='k1206'
  return {east,south,ref:String((east?3:1)+(south?0:1))}
}

function pair(east,z){
  const d=Math.min(survey.length-1.00001,Math.max(0,(z-1015)/10))
  const i=Math.floor(d),f=d-i
  const get=k=>survey[i][k]*(1-f)+survey[i+1][k]*f
  const a=get(east?3:1),b=get(east?4:2)
  return [(a+b)*.5,b-a]
}
export {pair as albtalCrossSection}
export function albtalLegs(ids,i,connect){
  const {east,south}=albtalPair(ids,i)
  const nose=south?1103.5:1066.5
  const point=z=>[pair(east,z)[0],z]
  const at=point(nose)
  const before=survey.filter(([z])=>z<nose).reverse().map(([z])=>point(z))
  const after=survey.filter(([z])=>z>nose).map(([z])=>point(z))
  for(const name of ['k89','k91'])connect(name,[at,...before],([,z])=>z<1010)
  for(const name of ['k1206','08215:1818','k6017'])connect(name,[at,...after],([,z])=>z>1171)
}

export function fitAlbtal(x,z,gap,stop){
  const east=stop.albtalPair==='east'
  for(let d=-129;d<=129;d++){
    const k=stop.pos+600+d,h=z[k]
    if(h<1015||h>1165)continue
    const [center,width]=pair(east,h)
    if(Math.abs(x[k]-center)>6.4)continue
    const blend=Math.min(1,(h-1015)/15,(1165-h)/15)
    x[k]+=(center-x[k])*blend
    const slope=(pair(east,h+2)[0]-pair(east,h-2)[0])/4
    gap[k]+=(width/Math.hypot(1,slope)-gap[k])*blend
  }
}

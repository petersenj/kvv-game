import { canvas,S } from '../rendering/geometry.js'
import { boardRows } from '../rendering/signage.js'
import { scheduledDepartures } from '../simulation/timetable.js'

const red=0xb5142e, silver=0x9da5a5
const lineColour={'1':'#edb900','2':'#80cde2','3':'#579c28','4':'#956a3e','5':'#59b6d2','6':'#9b6683',
  S1:'#019748',S11:'#019748',S2:'#af5b8c',S4:'#bd2556',S5:'#ad283c',S51:'#ad283c'}

// A waiting tram at the opposite edge can belong to a different branch.
// A fixed sign names the services at that edge independently of the driver.
function services(route,stop,other,ref){
  if(stop.id==='k58'){
    if(ref==='1')return [['5','Rheinhafen'],['17','Rheinhafen'],['S12','Rheinhafen']]
    if(ref==='3')return [['S5','Rheinberg / Wörth'],['S51','Germersheim']]
    return [['5','Durlach Bahnhof'],['17','Waldstadt'],['S5','Söllingen / Pforzheim'],['S12','Ittersbach']]
  }
  if(stop.id==='k501'){
    if(ref==='1')return []
    if(ref==='2')return [['17','Waldstadt über Hbf']]
    return [['5','Durlach Bahnhof'],['S12','Ittersbach']]
  }
  if(stop.id==='k18'){
    return ref==='2'?[['8','Wolfartsweier'],['18','Waldstadt']]:
      [['1','Heide'],['NL1','Oberreut']]
  }
  if((stop.id==='k611'&&ref==='1')||(stop.id==='k3012'&&ref==='2'))return []
  if(stop.id==='k603'){
    if(ref==='7')return [['5','Rheinhafen'],['17','Rheinhafen']]
    if(ref==='8')return [['5','Durlach Bahnhof'],['17','Waldstadt']]
    if(ref==='9')return [['3','Europahalle']]
    if(ref==='10')return [['3','Rintheim über Hbf']]
  }
  if(stop.id==='k51s'&&ref==='6')return []
  if(stop.id==='k7009'&&ref==='A')return [['70','Entenfang'],['71','Neureut Friedhof']]
  if(stop.id==='k7009'&&ref==='B')return [['71','Durlacher Tor']]
  if(ref&&['k41','k1201','k7','k7n','mu','k611','k3012','k37','k37w','k51','k51w','k51s',
    'k80','k84','k802','k603','k605','k402','k402s','k61','k61e','k62','k62w','k101','k105',
    'k606','k507','k7009','k107'].includes(stop.id)){
    const calls=scheduledDepartures(stop.id,{ref,horizon:480,limit:60})
    if(calls.length)return calls.map(q=>[q.line,q.target])
    if((stop.id==='k101'||stop.id==='k105')&&ref.endsWith('a'))return []
  }
  return boardRows(route,other,stop)
}

// Slim anthracite information pillars on Willy-Brandt-Platz.
function heilbronnPillar(g,w,h,ref){
  g.fillStyle='#48494c';g.fillRect(0,0,w,h)
  g.fillStyle='#159662';g.beginPath();g.arc(w*.5,139,112,0,Math.PI*2);g.fill()
  g.textBaseline='middle';g.textAlign='center'
  g.fillStyle='#f6faf8';g.font='800 216px Inter';g.fillText('S',w*.5,148)
  g.fillStyle='#a1a1a2';g.fillRect(0,275,w,2);g.fillRect(57,275,2,h-275)
  g.save();g.translate(30,572);g.rotate(-Math.PI*.5)
  g.fillStyle='#f6f7fa';g.font='520 31px Inter';g.fillText('Willy-Brandt-Platz',0,0,549);g.restore()
  g.fillStyle='#f2f3f5';g.font='660 27px Inter';g.fillText('Heilbronn Hbf',181,310,218)
  const directions=ref==='1'?['Karlsruhe','Eppingen','Schwaigern']:['Öhringen','Mosbach','Sinsheim']
  g.fillStyle='#e7e9ed';g.font='600 25px Inter';g.fillText(ref==='1'?'Gleis 1':'Gleis 2 und 3',181,367)
  for(let i=0;i<3;i++){
    const y=431+i*55
    g.fillStyle='#828486';g.fillRect(67,y-27,224,1.4)
    g.textAlign='left';g.fillStyle='#d2d7d9'
    g.font='520 20px Inter';g.fillText(directions[i],133,y,157)
    g.fillStyle='#f4f4f4';g.font='710 21px Inter'
    g.fillText(ref==='1'||i===0?'S4':'S4'+i,73,y)
  }
  g.fillStyle='#d7dde0';g.fillRect(67,590,224,1.4)
  g.textAlign='center';g.fillStyle='#fffcf4';g.font='600 20px Inter';g.fillText('Bus · Fernverkehr',180,628,214)
}

// Double-sided enamel stop plate. The destination list changes with the
// selected junction while its printed dimensions and mounting stay fixed.
export function polePlate(route,stop,other,ref,texture){
  const paint=(g,w,h)=>{
    if(stop.id==='08121:1114')return heilbronnPillar(g,w,h,ref)
    g.clearRect(0,0,w,h)
    g.lineWidth=1
    for(const [d,color] of [[0,'#a8162c'],[5,'#dc3440'],[10,'#f8f6ea']]){
      g.fillStyle=color
      g.beginPath()
      g.roundRect(d,d,w-2*d,h-2*d,(w-2*d)*.5)
      g.fill()
    }
    const text=(value,x,y,size,weight,style,max)=>{
      g.fillStyle=style;g.font=weight+' '+size+'px Inter'
      g.fillText(value,x,y,max)
    }
    g.textBaseline='middle'
    g.textAlign='center'
    for(const [r,c] of [[83,'#138457'],[73,'#ffd64b'],[61,'#008358'],[52,'#ffde56']]){
      g.beginPath();g.arc(w*.5,118,r,0,Math.PI*2);g.fillStyle=c;g.fill()
    }
    text('H',w*.5,120,99,750,'#087f55',106)
    text(stop.name,w*.5,225,stop.name.length>14?27:33,690,'#18262f',w-31)
    if(stop.sub)text(stop.sub,w*.5,253,20,530,'#263543',w-30)
    const type=/^[AB]$/.test(ref)?'Steig ':'Gleis '
    text(ref?type+ref:'Karlsruher Verkehrsverbund',w*.5,stop.sub?278:261,19,505,'#263543',w-30)
    const variants=services(route,stop,other,ref)
    const lines=variants.filter((q,i)=>variants.findIndex(v=>q[0]===v[0])===i)
    if(!lines.length)text(['k51s','k101','k105'].includes(stop.id)?'Ersatzhaltestelle':'Nur Ausstieg',w*.5,333,26,670,'#263543',w-38)
    for(let i=0;i<=3;i++){
      const y=298+i*71
      g.fillStyle='#80918e';g.fillRect(10,y,w-20,1.8)
      if(!lines[i])continue
      const [id,end]=lines[i]
      g.fillStyle=lineColour[id]||'#a62c46'
      g.beginPath();g.roundRect(23,y+15,66,42,id.startsWith('S')?17:4);g.fill()
      text(id,56,y+37,29,770,'white',57)
      g.textAlign='left'
      text(end,98,y+36,21,520,'#233342',w-116)
      g.textAlign='center'
    }
    g.fillStyle='#ab192e'
    g.beginPath();g.moveTo(98,568);g.lineTo(146,545);g.lineTo(133,562);g.lineTo(215,562)
    g.lineTo(179,580);g.lineTo(186,568);g.closePath();g.fill()
    text('KVV',w*.5,594,38,800,'#1b2c35',119)
  }
  if(!texture)return canvas(304,678,paint)
  paint(texture.image.getContext('2d'),304,678)
  texture.needsUpdate=true
  return texture
}

export function streetPole(b,signs,art,p,z) {
  const x=p.at(p.poleX??p.outer-.325),d=p.dir,y=3.085
  if(p.heilbronn){
    const u=p.island?x:p.at(p.outer-.952)
    b.box(u,1.62,z,.977,2.486,.194,0x444649,S.steel)
    b.box(u,.423,z,1.033,.096,.268,0x393e42,S.steel)
    for(const k of [-1,1]){
      signs.add(art.pole,[u,1.767,z+k*.104],.95,2.133,k===1?0:Math.PI)
      b.box(u+k*.481,1.628,z,.018,2.481,.205,silver,S.steel)
    }
    return
  }
  b.bar([x,.379,z],[x,2.77,z],.042,red,S.steel,9)
  b.bar([x,.378,z],[x,.454,z],.074,silver,S.steel,10)
  b.box(x,y,z,.606,.751,.048,red,S.steel)
  for(const k of [-1,1]){
    b.bar([x,y+k*.375,z-.025],[x,y+k*.375,z+.025],.302,red,S.steel,24)
    signs.add(art.pole,[x,y,z+k*.028],.611,1.363,k===1?0:Math.PI)
    b.box(x,1.641+k*.337,z,.112,.032,.105,silver,S.steel)
  }
  const front=x-d*.069
  b.box(front,1.656,z,.068,.88,.573,red,S.steel)
  b.box(front-d*.035,1.656,z,.006,.835,.524,0xf5f0e2)
  signs.add(art.map,[front-d*.045,1.656,z],.51,.809,-d*Math.PI/2)
  for(const k of [-1,1])b.box(front-d*.038,1.656+.25*k,z+.27,.018,.056,.018,silver,S.steel)
}

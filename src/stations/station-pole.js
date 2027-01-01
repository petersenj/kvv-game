import { canvas,S } from '../rendering/geometry.js'
import { directionLines,platformLines } from './pole-lines.js'
import { linePaint } from '../network/line-colors.js'

const red=0xb5142e, silver=0x9da5a5
// A plate holds four lines. Each further line extends it by the same row.
const plateWidth=304,plateHeight=678,lineSpace=242,lineRow=lineSpace/4

// A waiting tram at the opposite edge can belong to a different branch.
// A fixed sign names the services at that edge independently of the driver.
// An empty list marks an arrival platform, undefined one without main lines.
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
  if(stop.id==='k91'&&/^[AB]$/.test(ref))return []
  if(stop.id==='k7009'&&ref==='A')return [['70','Entenfang'],['71','Neureut Friedhof']]
  if(stop.id==='k7009'&&ref==='B')return [['71','Durlacher Tor']]
  if(ref&&['k41','k1201','k7','k7n','mu','k611','k3012','k37','k37w','k51','k51w','k51s',
    'k80','k84','k802','k603','k605','k402','k402s','k61','k61e','k62','k62w','k101','k105',
    'k606','k507','k7009','k107'].includes(stop.id)){
    const rows=platformLines(stop.id,ref)
    if(rows.length)return rows
    if((stop.id==='k101'||stop.id==='k105')&&ref.endsWith('a'))return []
  }
  const rows=directionLines(route,other,stop)
  return rows.length?rows:undefined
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
  const listed=services(route,stop,other,ref),lines=listed||[]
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
    if(!lines.length)text(['k51s','k101','k105'].includes(stop.id)?'Ersatzhaltestelle':
      stop.id==='k91'?'Bus':
      listed?'Nur Ausstieg':'Kein Linienverkehr',w*.5,333,26,670,'#263543',w-38)
    // Up to three lines have the full row height. A plate repainted for a
    // new direction keeps its size, so a longer list has to share the space.
    const extra=h-plateHeight,pitch=Math.min(71,(lineSpace+extra)/lines.length),scale=Math.min(1,pitch/46)
    for(let i=0;i<Math.max(4,lines.length);i++){
      const y=298+i*pitch
      if(y<545+extra){g.fillStyle='#80918e';g.fillRect(10,y,w-20,1.8)}
      if(!lines[i])continue
      const [id,end]=lines[i]
      const {fill,ink}=linePaint(id)
      g.fillStyle=fill
      const middle=y+pitch*.5+.9,height=42*scale
      g.beginPath();g.roundRect(23,middle-height*.5,66,height,(id.startsWith('S')?17:4)*scale);g.fill()
      text(id,56,middle+scale,29*scale,770,ink,57)
      g.textAlign='left'
      text(end,98,middle+scale,Math.min(21,29*scale),520,'#233342',w-116)
      g.textAlign='center'
    }
    g.fillStyle='#ab192e'
    g.beginPath();g.moveTo(98,568+extra);g.lineTo(146,545+extra);g.lineTo(133,562+extra);g.lineTo(215,562+extra)
    g.lineTo(179,580+extra);g.lineTo(186,568+extra);g.closePath();g.fill()
    text('KVV',w*.5,594+extra,38,800,'#1b2c35',119)
  }
  if(!texture){
    const more=stop.id==='08121:1114'?0:Math.max(0,lines.length-4)
    return canvas(plateWidth,plateHeight+Math.ceil(more*lineRow),paint)
  }
  paint(texture.image.getContext('2d'),plateWidth,texture.image.height)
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
  // A longer plate grows equally up and down from the same centre. The pole
  // is thicker than the plate and ends at its lower edge.
  const height=1.363*art.pole.image.height/plateHeight,reach=height*.5-.3065,bottom=y-reach-.302
  b.bar([x,.379,z],[x,bottom+.003,z],.042,red,S.steel,9)
  b.bar([x,.378,z],[x,.454,z],.074,silver,S.steel,10)
  b.box(x,y,z,.606,reach*2,.048,red,S.steel)
  // The timetable case moves down where a long plate needs its space.
  const panel=Math.min(1.656,bottom-.48)
  for(const k of [-1,1]){
    b.bar([x,y+k*reach,z-.025],[x,y+k*reach,z+.025],.302,red,S.steel,24)
    signs.add(art.pole,[x,y,z+k*.028],.611,height,k===1?0:Math.PI)
    b.box(x,panel-.015+k*.337,z,.112,.032,.105,silver,S.steel)
  }
  const front=x-d*.069
  b.box(front,panel,z,.068,.88,.573,red,S.steel)
  b.box(front-d*.035,panel,z,.006,.835,.524,0xf5f0e2)
  signs.add(art.map,[front-d*.045,panel,z],.51,.809,-d*Math.PI/2)
  for(const k of [-1,1])b.box(front-d*.038,panel+.25*k,z+.27,.018,.056,.018,silver,S.steel)
}

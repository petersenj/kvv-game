import * as T from 'three'
import { Batch, S, decal, glow } from '../../rendering/geometry.js'
import { seat } from './salon-shared.js'
import { driverFootwell } from '../train-driver.js'
import { lampBulb,comboLamp } from './lamp-bulb.js'

export const key='regional'
export const model='ET 2010'

// Nominal ET 2010 length and door count from https://www.avg.info/index.php?id=1791
// A three-section, middle-floor Stadtbahn. Vehicle coordinates are metres
// aft of the front coupler, measured separately in each articulated section.
export const regionalLengths=[12.69,10.6,12.69]
export const regionalPitch=.51
export const regionalDoors=[5.51,10.74,26.26,31.49]
const yellow=0xffaf02,red=0xc41121,black=0x0b121a
const graphite=0x242c33,chrome=0x8c979d

// The lower fairing and the headlight panel flare towards the belt line.
// The windscreen is recessed, tilted and wider at the top than at its base.
const contour=[
  [.247,.492,.869],[.282,.39,.934],[.325,.319,.956],
  [.393,.247,.978],[.49,.182,.989],[.599,.141,.997],
  [.689,.11,1.005],[.753,.088,1.01],[.807,.079,1.015],
  [.832,.089,1.018],[.957,.079,1.018],[1.121,.072,1.019],
  [1.292,.063,1.023],[1.462,.061,1.027],[1.545,.075,1.029],
  [1.595,.114,1.025],[1.634,.142,1.021],[1.69,.156,1.023],
  [1.762,.173,1.026],[1.928,.209,1.04],[2.697,.384,1.083],
  [2.841,.419,1.09],[2.918,.44,1.096],[2.974,.451,1.099],
  [3.066,.477,1.107],[3.269,.524,1.111],[3.335,.546,1.099],
  [3.386,.577,1.084],[3.417,.63,1.065],[3.435,.701,1.028],
  [3.454,.759,.99],[3.633,.84,.973],[3.697,.911,.924],[3.713,1.006,.867]
]
function face(x,y,offset=0){
  let j=1
  while(j<contour.length-1 && contour[j][0]<y)j++
  const [a,z]=contour[j-1],[b,q]=contour[j]
  return [x,y,z+(q-z)*(y-a)/(b-a)+.102*x*x-offset]
}
function noseText(group,tex,y,w,h,depth) {
  const geo=new T.PlaneGeometry(w,h,18,3),pos=geo.attributes.position
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,...face(-pos.getX(i),y+pos.getY(i),depth))
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,side:T.DoubleSide,depthWrite:false}))
  mesh.renderOrder=2;group.add(mesh)
}
function bladeParts(b) {
  const start=b.p.length
  for(const x of [-.045,.025]){
    b.bar(face(x,1.617,.038),face(.774+x,2.351,.044),.015,0x15191b,S.rubber,8)
    b.bar(face(x,1.617,.053),face(.774+x,2.351,.059),.005,0x444b50,S.steel,5)
  }
  const joint=b.p.length
  b.bar(face(.791,1.834,.022),face(.846,2.905,.023),.017,0x090d11,S.rubber,8)
  b.bar(face(.818,2.17,.041),face(.847,2.714,.041),.009,0x31383e,S.steel,6)
  b.bar(face(.727,2.35,.039),face(.826,2.375,.034),.027,0x101419,S.rubber,9)
  b.bar(face(.815,2.348,.033),face(.815,2.348,.061),.031,0x242931,S.steel,8)
  for(let i=start;i<b.p.length;i+=3)b.p[i]*=-1
  return {joint,end:b.p.length}
}
export function regionalWiper(parent,mat){
  const b=new Batch(),{joint,end}=bladeParts(b)
  const p=b.mesh(mat.main,parent).geometry.attributes.position
  const rest=p.array.slice()
  p.setUsage(T.DynamicDrawUsage)
  return sweep=>{
    const angle=.76+(Math.PI-1.52)*sweep
    const dx=(Math.cos(.76)-Math.cos(angle))*1.081,dy=(Math.sin(angle)-Math.sin(.76))*.162
    for(let i=0;i<end;i+=3){
      const x=rest[i],y=rest[i+1],z=rest[i+2]
      const f=i<joint?Math.max(0,Math.min(1,(y-1.617)/.734)):1
      const u=x+dx*f,v=y+dy*f
      p.setXYZ(i/3,u,v,z+(v-y)*.225+(u*u-x*x)*.102)
    }
    p.needsUpdate=true
  }
}

// The topmost lamp combines tail light, brake light and indicator. Another brake
// light sits behind the foot of the windscreen. Along the side there is an
// indicator on the pillar behind each cab door. The middle section has two, after
// its first and before its last window.
const sideLamp={x:1.355,y:[2.06],size:[.014,.088,.032],housing:true}
export const lamps={point:face,combo:[.897,1.376,.06],centre:[0,1.755,.197,.33,.026],side:{
  end:[{...sideLamp,z:3.4675}],
  middle:[{...sideLamp,z:1.514},{...sideLamp,z:9.086}]}}

export function regionalFront(b,glass,parent,mat,sign,logos,tail,fitCab,traffic){
  const panel=(first,last,c,m=S.paint,buf=b,width=i=>contour[i][2])=>{
    const rows=[]
    for(let i=first;i<=last;i++){
      rows.push(Array.from({length:29},(_,k)=>face((k/14-1)*width(i),contour[i][0])))
    }
    buf.loft(rows,c,m,false)
  }
  const paintEdge=[.382,.57,.667,.765,.832,.901,.948,.999,1.015]
  const blackEdge=[0,0,0,0,0,.533,.695,.784,.837,.846,.905,.945,.98,1.01,1.029,1.025,1.021]
  const windowEdge=[.818,.863,.887,.92,.986,.989,.978,.934]
  panel(0,4,yellow,S.paint,b,i=>paintEdge[i])
  // Smooth the U-shaped return under the number plate.
  const chin=Array.from({length:24},(_,j)=>{
    const y=.49+.317*j/23
    const radius=.837*Math.pow(j/23,.35)
    return {y,radius}
  })
  b.loft(chin.map(({y,radius})=>Array.from({length:27},(_,j)=>face((j/13-1)*radius,y))),black,S.paint,false)
  panel(8,9,0x04070c,S.rubber)
  panel(9,16,0x222930,S.paint,b,i=>blackEdge[i])
  panel(16,23,0x152531,S.window,glass,i=>windowEdge[i-16])
  panel(23,29,black)
  panel(29,33,0x202830)
  const crown=Array.from({length:29},(_,i)=>face((i/14-1)*.867,3.713))
  b.loft([crown,crown.map(([x])=>[x,3.713,2.21])],graphite,S.steel,false)
  b.loft([[-1.199,3.713,2.21],[1.199,3.713,2.21]].map(([x,y,z])=>
    [[x,y,z],[x*.962,3.577,2.397],[x*.962,3.347,2.397]]),graphite,S.steel,false)
  // Form the borders from the same vertices as the glazing. The colour
  // boundaries follow the shape of the moulding, including the chin recess.
  for(const d of [-1,1]){
    const f=(x,y,k=0)=>face(x*d,y,k)
    const area=(lo,hi,inside,outside,c,m=S.paint)=>{
      const rows=[]
      for(let j=lo;j<=hi;j++){
        const a=inside(j),w=outside(j)-a
        rows.push(Array.from({length:8},(_,k)=>f(a+w*k/7,contour[j][0])))
      }
      b.loft(rows,c,m,false)
    }
    b.loft(chin.map(({y,radius})=>{
      const i=contour.findIndex(v=>v[0]>=y)
      const t=(y-contour[i-1][0])/(contour[i][0]-contour[i-1][0])
      const limit=paintEdge[i-1]+t*(paintEdge[i]-paintEdge[i-1])
      return Array.from({length:6},(_,j)=>f(radius+(limit-radius)*j/5,y))
    }),yellow,S.paint,false)
    area(0,8,i=>paintEdge[i],i=>contour[i][2],red)
    area(9,16,i=>blackEdge[i],i=>contour[i][2],yellow)
    area(16,23,i=>windowEdge[i-16],i=>contour[i][2],black)
    // The front corners roll into the cab side glass under a curved yellow arch.
    const corners=contour.map(([y,z,w],i)=>{
      const limit=i<3?1.235+.024*i:i>=29?1.199:1.298
      const start=z+.102*w*w
      return Array.from({length:19},(_,k)=>{
        const t=k/18,curve=(1-Math.cos(t*Math.PI/2))
        return [d*(w+(limit-w)*Math.sin(t*Math.PI/2)),y,start+(2.21-start)*curve]
      })
    })
    const cover=(lo,hi,from,to,c,m=S.paint,buf=b)=>
      buf.loft(corners.slice(lo,hi+1).map(row=>row.slice(from,to+1)),c,m,false)
    cover(0,8,0,18,red)
    cover(8,14,0,18,yellow)
    cover(14,24,0,2,black)
    cover(14,24,17,18,black)
    const flank=contour.slice(14,25).map(([y,z,w],j)=>{
      const x=2.88+Math.pow(j/10,3.8)*7.18
      const start=z+.102*w*w
      const at=k=>[d*(w+(1.298-w)*Math.sin(k*Math.PI/36)),y,start+(2.21-start)*(1-Math.cos(k*Math.PI/36))]
      return [corners[14+j][2],at(x),at(x+.43),...Array.from({length:12},(_,i)=>at(x+.43+(17-x-.43)*i/11))]
    })
    b.loft(flank.map(r=>r.slice(0,2)),yellow,S.paint,false)
    b.loft(flank.map(r=>r.slice(1,3)),black,S.rubber,false)
    glass.loft(flank.map(r=>r.slice(3)),0x233541,S.glass,false)
    cover(24,28,0,4,black)
    cover(24,28,4,18,yellow)
    cover(28,29,0,18,0x161b22,S.rubber)
    cover(29,33,0,18,graphite)
    b.loft([corners.at(-1),corners.at(-1).map(([,y,z])=>[d*.867,y,z])],graphite,S.steel,false)
    // Marker lights, dipped projectors, indicators and tail lights.
    const oval=(x,y,r,h,depth,color,m=S.paint)=>{
      b.fan(Array.from({length:24},(_,j)=>{
        const a=j*Math.PI/12
        return f(x+r*Math.cos(a),y+h*Math.sin(a),depth)
      }),color,m)
    }
    for(const [x,y,w] of [[.758,1.079,.163],[.831,1.221,.128],[.868,1.374,.109]]){
      oval(x,y,w+.006,.081,.013,0x4c5357,S.steel)
      oval(x,y,w,.073,.02,0x04080b,S.rubber)
    }
    for(const [j,[x,y,r]] of [[.694,1.08,.044],[.844,1.08,.05],[.867,1.222,.047],[.897,1.376,.051]].entries()){
      if(j===3){
        comboLamp(b,depth=>f(x,y,depth),lamps.combo[2],tail)
        if(tail)glow(parent,mat.flare,f(x,y,.085),.9,.85,0xff3d1c,.4)
        continue
      }
      const on=!tail&&j>0
      const color=on?0xf7fbff:0x1f2c36
      lampBulb(b,depth=>f(x,y,depth),r,color,on?0xfffdf1:0x54636e)
      if(on&&j===1){
        glow(parent,mat.flare,f(x,y,.085),1.04,1.1,0xe9f7ff,.94)
        if(!traffic)glow(parent,mat.flare,f(x,y,.09),1.83,.112,0xd9eaff,.65)
      }
    }
    oval(.781,1.775,.114,.118,.008,0x151e24,S.rubber)
    oval(.781,1.775,.085,.088,.015,0xaabbbd,S.steel)
    oval(.872,.702,.056,.043,.013,0x7d1815,S.paint)
    oval(.874,.699,.039,.028,.018,0xa63024,S.light)
    oval(.731,3.588,.073,.067,.011,0x09131a,S.rubber)
    // Recessed maintenance seam outlining the nose shield.
    b.loft(contour.slice(9,17).map(([y])=>{
      const x=.326+.155*(y-.82)
      return [f(x,y,.008),f(x+.017,y,.008)]
    }),0x05080d,S.rubber,false)
    const at=(x,y,z)=>[d*x,y,z]
    b.box(d*1.193,3.236,.865,.121,.156,.222,0x111921,S.rubber)
    b.bar(at(1.244,3.227,.854),at(1.258,3.227,.854),.033,chrome,S.steel,8)
    b.bar(at(1.115,3.281,.869),at(1.501,3.281,.848),.016,graphite,S.steel)
    b.bar(at(1.475,3.275,.848),at(1.535,3.195,.858),.017,graphite,S.steel)
    b.bar(at(1.11,3.172,.87),at(1.533,3.171,.858),.012,graphite,S.steel)
    b.bar(at(1.535,3.195,.857),at(1.535,2.857,.857),.017,graphite,S.steel)
    b.box(d*1.535,2.715,.857,.167,.326,.081,0x151c24,S.rubber)
    b.panel(d*1.535,2.715,.901,.153,.315,.024,0x425968,S.glass)
    b.box(d*1.534,2.689,.813,.136,.013,.008,0x2d3539,S.steel)
    for(const z of [1.708,1.999]){
      b.box(d*1.301,.662,z,.021,.043,.048,0x903022,S.steel)
    }
    b.box(d*1.304,1.328,1.977,.041,.046,.183,chrome,S.steel)
  }
  b.box(0,3.583,1.628,1.831,.193,1.374,graphite,S.steel)
  if(!traffic){
    b.box(0,3.726,1.655,1.738,.027,.814,0x424e56,S.steel)
    for(const d of [-1,1]){
      b.box(d*.807,3.743,1.655,.028,.021,.767,0x1e272c,S.rubber)
      b.bar([d*.535,3.721,1.877],[d*.535,3.815,1.877],.052,chrome,S.steel,10)
      b.bar([d*.535,3.815,1.877],[d*.535,3.961,1.877],.039,0xb6b8b2,S.steel,10)
    }
  }
  b.box(0,3.514,2.131,2.23,.154,.165,graphite,S.steel)
  b.panel(0,3.577,.795,.257,.244,.041,0x0b151d,S.rubber)
  b.bar([0,3.576,.895],[0,3.576,.774],.107,graphite,S.steel,16)
  b.bar([0,3.576,.794],[0,3.576,.755],.094,chrome,S.steel,16)
  b.bar([0,3.576,.755],[0,3.576,.748],.068,tail?0x343233:0xfffbed,S.light,16)
  if(!tail&&!traffic)glow(parent,mat.flare,[0,3.574,.73],.84,.87,0xfffbef,.68)
  b.box(0,1.755,.212,.37,.05,.018,0x15191c,S.rubber)
  b.box(0,1.755,.202,.33,.026,.006,0x5a1a18,S.paint)
  noseText(parent,sign,3.154,1.845,.291,.016)
  noseText(parent,logos.front,1.184,.476,.23,.012)
  noseText(parent,logos.whiteNumber,.711,.324,.142,.017)
  b.bar([0,1.612,.121],[0,1.612,.063],.058,graphite,S.steel)
  if(tail||traffic)bladeParts(b)
  // Coupler pocket and the heavy skirts over the end bogie.
  b.box(0,.365,.793,1.762,.291,.483,0x151c20,S.rubber)
  b.box(0,.236,1.017,1.526,.15,.833,0x242c32,S.rubber)
  b.box(0,.23,.397,.38,.205,.566,0x232b30,S.steel)
  b.box(0,.354,.308,.426,.027,.441,0x323d45,S.steel)
  b.bar([-.201,.29,.307],[.201,.29,.307],.052,0x45535b,S.steel,10)
  b.box(0,.243,.097,.331,.164,.102,0x384049,S.steel)
  b.box(0,.239,.04,.205,.117,.034,0x151b20,S.rubber)
  for(const d of [-1,1]){
    b.bar([d*.129,.248,.041],[d*.129,.248,.027],.019,chrome,S.steel,6)
    b.bar([d*.256,.211,.701],[d*.256,.132,.307],.041,black,S.rubber,8)
    b.bar([d*.256,.132,.307],[d*.132,.157,.081],.028,graphite,S.steel,8)
    b.bar([d*.211,.216,.512],[d*.173,.107,.194],.038,black,S.rubber)
    b.bar([d*.173,.107,.194],[d*.146,.224,.114],.031,black,S.rubber)
  }
  const start=b.p.length
  fitCab(b,tail)
  for(let i=start;i<b.p.length;i+=3){
    b.p[i]*=.972
    b.p[i+1]+=.328
    b.p[i+2]=.235+b.p[i+2]*1.136
  }
}

// Both entrances are in the end cars. The intermediate section is continuous.
export function regionalSide(b,glass,group,car,d,start,end,openings,sign,logos,pane) {
  const width=end-start,mid=(start+end)/2
  const side=(w,y,z,s,h,l,c,m=S.paint)=>b.box(d*w,y,z,s,h,l,c,m)
  const rail=(h,w,t,c,m=S.paint)=>side(w,h,mid,t,.019,width,c,m)
  const edge=[[2.869,1.31],[2.901,1.317],[3.183,1.318],[3.272,1.297],[3.323,1.252],[3.339,1.174]]
  b.loft([start,end].map(z=>edge.map(([y,w])=>[d*w,y,z])),yellow,S.paint,false)
  side(1.263,2.834,mid,.096,.071,width,black,S.rubber)
  rail(2.892,1.314,.038,0x151d22,S.rubber)
  rail(3.289,1.286,.03,0xae7309,S.steel)
  rail(3.334,1.194,.036,0xe0e4e6,S.steel)
  rail(3.352,1.189,.028,black,S.rubber)
  for(const z of openings){
    side(1.219,.47,z,.211,.271,1.477,red)
    side(1.296,.522,z,.085,.131,1.461,graphite,S.rubber)
    side(1.304,.589,z,.067,.028,1.439,chrome,S.steel)
    side(1.286,2.814,z,.087,.169,1.515,black,S.rubber)
    side(1.332,2.783,z,.012,.021,1.283,0xfffcf2,S.light)
    for(const k of [-1,1]){
      const zz=z+.747*k
      side(1.283,1.729,zz,.072,2.23,.085,black,S.rubber)
      side(1.221,1.692,zz,.069,2.178,.082,0xb7b8b2,S.cab)
      side(1.324,3.073,zz,.01,.361,.009,0x9b6b17,S.body)
      side(1.332,2.978,zz,.014,.032,.068,0xbab9af,S.steel)
    }
  }
  const spans=openings.length?[[start,openings[0]-.781],[openings[0]+.781,openings[1]-.781],[openings[1]+.781,end]]:[[start,end]]
  for(const [a,c] of spans){
    const len=c-a,z=(a+c)*.5
    const base=[[.203,1.194],[.266,1.242],[.324,1.286],[.402,1.307],[.759,1.309],[.791,1.31],[1.458,1.309],[1.478,1.307]]
    const course=[a,c].map(zz=>base.map(([y,w])=>[d*w,y,zz]))
    b.loft(course.map(r=>r.slice(0,2)),0x252b30,S.rubber,false)
    b.loft(course.map(r=>r.slice(1,6)),red,S.paint,false)
    b.loft(course.map(r=>r.slice(5)),yellow,S.paint,false)
    side(1.226,1.013,z,.115,.903,len,0xc0c1ba,S.cab)
    side(1.271,1.458,z,.078,.054,len,black,S.rubber)
    side(1.311,.604,z,.008,.012,len,0x8e1215,S.body)
    side(1.303,.347,z,.019,.016,len,0x951a1b,S.body)
    const n=Math.max(1,Math.round(len/1.524)),step=len/n
    for(let i=0;i<n;i++){
      const u=a+(i+.5)*step
      pane(b,glass,d*1.304,2.156,u,step,1.416,d,.043,S.glass)
      side(1.242,2.135,u-step*.5,.087,1.416,.092,0xd1cdc9,S.cab)
      if(i){
        side(1.313,2.966,u-step*.5,.009,.154,.009,0x88591a,S.body)
        side(1.314,1.124,u-step*.5,.008,.653,.007,0xbe8219,S.body)
      }
      if(i%3===1){
        side(1.313,2.625,u,.019,.027,step-.089,0x172025,S.rubber)
        side(1.32,2.646,u,.012,.013,step-.09,0x6a7579,S.steel)
      }
      for(const k of [-1,1]){
        side(1.317,.73,u+k*.424*step,.009,.018,.02,chrome,S.steel)
        side(1.315,.422,u+k*.424*step,.011,.015,.017,0x8a8882,S.steel)
      }
    }
  }
  const badge=car===2?end-.514:start+.514
  decal(group,logos.wordmark,[d*1.332,3.093,badge],.384,.186,d*Math.PI/2)
  decal(group,logos.serial,[d*1.324,.686,badge],.226,.099,d*Math.PI/2)
  if(car===1){
    const p=mid-d*2.206
    side(1.298,2.591,p,.068,.313,1.652,black,S.rubber)
    decal(group,sign,[d*1.337,2.59,p],1.551,.264,d*Math.PI/2,0,false)
    for(const dr of [-1,1]){
      const z=mid+dr*4.388
      side(1.311,3.112,z,.034,.177,.968,0x4e4640,S.body)
      for(let j=0;j<5;j++)side(1.332,3.049+j*.032,z,.013,.018,.938,0xe39c0b,S.body)
    }
  }else{
    const z=car===0?start+1.153:end-1.153
    side(1.302,1.162,z,.034,.051,.172,0xa0a5a1,S.steel)
    side(1.305,.531,z,.031,.189,.429,graphite,S.rubber)
    side(1.326,.483,z,.113,.029,.354,chrome,S.steel)
    side(1.305,.606,car===0?start+.235:end-.235,.056,.049,.104,0xffd379,S.light)
    side(1.303,1.056,z-.064,.032,.13,.224,0xdda018)
    side(1.319,1.086,z-.064,.013,.021,.109,0x756029,S.steel)
  }
}
export function regionalGear(b,car,start,end,len){
  const mid=(start+end)/2,w=end-start
  b.box(0,.438,mid,2.328,.263,w,0x172024,S.rubber)
  b.box(0,3.129,mid,2.421,.348,w,chrome,S.steel)
  b.box(0,3.442,mid,2.317,.272,w,0x3c474f,S.steel)
  for(const d of [-1,1]){
    b.box(d*1.172,3.446,mid,.078,.172,w,0x59676c,S.steel)
    b.bar([d*1.189,3.568,start+.042],[d*1.189,3.568,end-.042],.027,0x1e2b34,S.rubber)
    for(let j=0;j<9;j++){
      const z=start+w*(j+.5)/9
      b.box(d*1.211,3.449,z,.023,.174,.017,0x252e34,S.steel)
      b.box(d*1.224,3.493,z,.022,.035,.041,chrome,S.steel)
    }
  }
  const trucks=car===1?[1.765,len-1.765]:[car===0?3.29:len-3.29]
  for(const z of trucks){
    b.box(0,.309,z,2.112,.417,2.531,black,S.rubber)
    for(const d of [-1,1])for(const k of [-1,1]){
      const x=d*.717,zz=z+k*.824
      b.bar([x-d*.071,.381,zz],[x+d*.078,.381,zz],.316,0x606a71,S.steel,18)
      b.bar([x+d*.078,.381,zz],[x+d*.116,.381,zz],.279,0x1f282d,S.rubber,16)
      b.bar([x+d*.116,.381,zz],[x+d*.197,.381,zz],.142,0x47535d,S.steel,12)
      b.box(d*1.037,.224,zz,.152,.113,.39,0x32383d,S.rubber)
    }
  }
  if(car!==1){
    const u=car===0?5.27:len-5.27
    b.box(0,3.68,u,1.833,.206,4.244,0x56636a,S.steel)
    for(let j=-11;j<=11;j++){
      b.box(0,3.79,u+j*.163,1.7,.04,.074,0x1c272c,S.rubber)
    }
    for(const d of [-1,1])b.bar([d*.524,3.491,u],[d*.524,3.94,u],.054,chrome,S.steel)
    return
  }
  // Twin carbon strips at the same contact height as the overhead wire.
  for(const d of [-1,1]){
    for(const z of [mid-1.062,mid+1.295]){
      b.bar([d*.512,3.572,z],[d*.512,3.782,z],.081,0x463230,S.steel,8)
      for(let n=0;n<3;n++)b.bar([d*.512,3.611+n*.053,z],[d*.512,3.634+n*.053,z],.106,0x38252b,S.rubber,10)
    }
    b.box(d*.512,3.812,mid+.169,.111,.09,2.624,graphite,S.steel)
    b.bar([d*.421,3.827,mid+1.29],[d*.33,4.168,mid-.887],.043,graphite,S.steel,8)
    b.bar([d*.33,4.168,mid-.887],[d*.276,4.64,mid+.938],.031,graphite,S.steel,8)
    b.bar([d*.28,4.183,mid-.841],[d*.37,4.567,mid+.937],.017,graphite,S.steel,6)
    b.bar([d*.36,4.646,mid+.942],[d*.36,4.698,mid+.942],.039,chrome,S.steel)
    b.box(d*.398,4.699,mid+.942,.069,.036,.535,graphite,S.steel)
  }
  for(const k of [-1,1]){
    const z=mid+.941+k*.24
    b.box(0,4.734,z,1.512,.035,.062,graphite,S.steel)
    for(const d of [-1,1]){
      b.bar([d*.751,4.732,z],[d*.905,4.601,z],.021,graphite,S.steel,8)
    }
  }
}

const light=0xf7eed9

// The ET has a raised deck above the end bogies, opposing pairs of seats,
// steel grab rails and a continuously accessible central gangway.
export function addRegionalSalon(group,b,sign,car,start,end,openings,seatedRider){
  const first=b.p.length
  const ivory=0xe5dfcf,slate=0x5c6166,steel=0xa2adb3
  const mid=(start+end)/2,len=end-start
  b.box(0,.37,mid,2.528,.121,len,slate,S.cab)
  b.box(0,.43,mid,.686,.008,len,0x515555,S.cab)
  b.box(0,2.82,mid,2.54,.146,len,ivory,S.cab)
  for(const d of [-1,1]){
    b.box(d*.419,2.719,mid,.027,.063,len,0x6a6f6f,S.steel)
    b.box(d*.581,2.728,mid,.291,.051,len,0xb7b9b3,S.cab)
    b.box(d*.738,2.717,mid,.028,.052,len,0x5e686d,S.steel)
    b.box(d*.515,2.686,mid,.016,.018,len,0x919999,S.steel)
    for(let i=0;i<Math.floor(len/1.065);i++){
      const z=start+.545+i*1.065
      b.box(d*.609,2.697,z,.163,.023,.998,light,S.light)
      b.bar([d*.517,2.692,z],[d*.517,2.466,z],.017,steel,S.steel)
      b.box(d*.344,.437,z,.012,.008,1.063,0xa0a5a2,S.cab)
    }
    b.bar([d*.517,2.464,start+.033],[d*.517,2.464,end-.033],.021,steel,S.steel)
    b.loft([start,end].map(z=>[[d*.738,2.72,z],[d*1.024,2.694,z],[d*1.23,2.525,z]]),ivory,S.cab,false)
    for(const z of openings){
      b.box(d*.872,.437,z,.828,.012,1.407,0x6f7776,S.cab)
      b.box(d*1.224,.441,z,.105,.014,1.426,0xf5c62a,S.cab)
      for(const s of [-1,1]){
        const v=z+s*.739
        b.box(d*1.181,1.552,v,.082,2.223,.087,ivory,S.cab)
        b.bar([d*1.061,.446,v],[d*1.061,2.659,v],.024,steel,S.steel)
        b.bar([d*1.061,2.464,v],[d*.517,2.464,v],.019,steel,S.steel)
        b.bar([d*1.061,1.248,v],[d*.563,1.248,v],.021,steel,S.steel)
        b.bar([d*.563,.445,v],[d*.563,1.248,v],.023,steel,S.steel)
        b.box(d*1.057,1.439,v,.093,.162,.094,0x393e42,S.cab)
        b.box(d*1.008,1.466,v,.032,.073,.065,0xe6b528,S.cab)
        b.box(d*.99,1.466,v,.012,.032,.037,0xb62123,S.cab)
      }
    }
  }
  const banks=car===1?[[mid-2.389,4],[mid+2.389,4]]:[[car===0?3.428:end-1.217,2],[(openings[0]+openings[1])/2,4]]
  let row=0
  for(const [center,count] of banks){
    const upper=car!==1&&count===2
    const base=upper?.188:0
    if(upper){
      b.box(0,.524,center,2.491,.188,2.437,slate,S.cab)
      b.box(0,.621,center+(car===0?1:-1)*1.163,2.497,.011,.078,0xfddc47,S.cab)
    }
    for(let i=0;i<count;i++,row++){
      const z=center+(i-(count-1)/2)*(upper?1.294:.849),dir=i<count/2?1:-1
      const from=b.p.length
      for(const d of [-1,1]){
        for(const x of [.541,.979])seat(b,d*x,z,dir,true)
        if((row*3+car+d+5)%7===0){
          const p=b.attr.length
          seatedRider(b,d*.979,z-dir*.073,dir*Math.PI/2,(car*5+row)%12)
          for(let n=p+3;n<b.attr.length;n+=4)if(b.attr[n]===S.matte)b.attr[n]=S.cab
        }
      }
      if(upper)for(let k=from+1;k<b.p.length;k+=3)b.p[k]+=base
    }
  }
  for(const z of [start,end]){
    const facing=z===start?1:-1
    if((car===0&&facing===1)||(car===2&&facing===-1))continue
    for(const d of [-1,1]){
      b.box(d*.969,1.528,z,.596,2.231,.117,ivory,S.cab)
      b.box(d*.668,1.527,z+.061*facing,.069,2.212,.096,steel,S.steel)
      b.bar([d*.728,.439,z+.196*facing],[d*.728,2.467,z+.196*facing],.025,steel,S.steel)
      b.box(d*.873,1.866,z+.089*facing,.092,.183,.042,0xb93c23,S.cab)
    }
    b.box(0,2.604,z,1.493,.281,.169,ivory,S.cab)
  }
  const dz=car===1?mid:(openings[0]+openings[1])/2
  b.box(0,2.426,dz,1.032,.349,.144,0x232b30,S.cab)
  for(const d of [-1,1]){
    b.bar([d*.389,2.571,dz],[d*.389,2.756,dz],.024,steel,S.steel)
    decal(group,sign,[0,2.619,dz+d*.076],.975,.274,d===1?0:Math.PI,0,false)
  }
  if(car!==1){
    const z=car===0?start:end,d=car===0?1:-1
    b.box(0,1.554,z,2.471,2.286,.062,ivory,S.cab)
    b.box(0,1.649,z+d*.05,.87,2.074,.039,0x6d777e,S.cab)
    b.panel(0,1.835,z+d*.078,.712,1.088,.055,0x24353d,S.glass)
    b.box(.287,1.258,z+d*.112,.152,.036,.048,steel,S.steel)
  }
  for(let i=first+1;i<b.p.length;i+=3)b.p[i]+=.2
}

export function regionalCabin(b,tail) {
  const panel=0x46525b,trim=0x252f35,dash=0x6a777d,black=0x080e15,rim=0x707c85
  b.box(0,.633,1.061,2.094,.15,1.324,0x272e35)
  b.box(0,2.646,1.099,2.301,.049,1.254,trim)
  b.box(0,1.715,1.711,2.431,2.047,.062,trim)
  b.panel(0,1.997,1.673,.654,1.084,.034,0x0b161b,S.glass)
  b.box(0,2.483,.578,2.055,.179,.048,0x3e464e)
  b.box(0,2.401,.556,2.061,.022,.03,black,S.rubber)
  for(const d of [-1,1]){
    b.box(d*.706,2.601,1.008,.056,.024,1.006,0xd4e7eb,S.light)
    b.box(d*.746,1.805,1.664,.557,1.618,.034,0x323d46)
    b.box(d*.904,1.793,1.627,.024,.725,.033,0x7d8e97,S.steel)
    b.box(d*1.194,1.037,1.19,.079,.394,1.073,panel)
    b.box(d*1.133,1.348,1.274,.189,.119,.82,trim)
    b.box(d*.923,2.216,.747,.239,.366,.111,0x0a0c11,S.rubber)
    b.box(d*.918,2.215,.687,.204,.322,.028,0x34454e,S.window)
    for(let i=0;i<5;i++)b.box(d*.817,2.172-i*.033,.669,.015,.016,.014,i===4?0x65b554:trim,S.light)
    b.bar([d*.907,2.521,.765],[d*.907,2.347,.765],.019,trim,S.steel,6)
  }
  if(tail){
    b.box(0,1.242,.607,1.995,.417,.774,panel)
    b.box(0,1.426,.63,2.018,.102,.794,0x3b474f)
  }else driverFootwell(b,panel)
  b.box(0,1.465,.68,2.043,.038,.685,0x667480,S.cab)
  b.box(0,1.464,.7,1.895,.012,.691,0x171d24,S.cab)
  b.box(0,1.34,.383,2.021,.067,.31,0x19232b)
  b.box(0,1.379,.306,1.934,.012,.166,rim,S.steel)
  b.box(0,1.498,.77,1.772,.05,.403,0x232e36)
  b.loft([1.511,1.705].map((y,i)=>[[-.618+i*.067,y,.374+i*.11],[.553-i*.067,y,.374+i*.11]]),dash,S.cab,false)
  b.loft([.484,.528].map(z=>[[-.55,1.705,z],[.487,1.705,z]]),0x2e3740,S.cab,false)
  for(let i=0;i<11;i++)b.box(-.25+i*.045,1.6,.416,.024,.09,.014,0x222e37)
  b.box(.68,1.566,.55,.219,.124,.173,trim)
  b.bar([.683,1.566,.55],[.683,1.681,.55],.046,0x8e3030)
  b.bar([-.636,1.53,.809],[-.636,1.668,.739],.016,trim,S.steel)
  b.bar([-.689,1.684,.739],[-.583,1.684,.739],.031,0x202429,S.rubber)
  b.box(0,1.279,1.279,.494,.125,.432,0x132129)
  b.panel(0,1.657,1.473,.539,.835,.115,0x161b23)
  b.sphere(0,1.977,1.451,.199,.225,.079,0x1b262f,S.cab)
}

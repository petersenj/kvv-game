import { S,canvas,decal,mix,tint } from '../../rendering/geometry.js'
import { durlachFront } from './depot-buildings-durlach.js'
import { modernFront } from './depot-buildings-modern.js'
import { historicFront } from './depot-buildings-historic.js'
import { regionalFront } from './depot-buildings-regional.js'

// Window divisions, finishes and projecting trim are architectural
// approximations. The wall lengths, roof faces and mapped doors come from
// the survey. Key special treatments by OSM ID to leave adjacent buildings
// at the same stop independent, e.g. the hall and offices at Pforzheim.
const finishes={
  // plaster or stone, surrounds, pitched roof, window frames, facade type
  w33354672:[0xd6c4a8,0xc0ad8e,0x684940,0xeee9db,'arcade'],  // Karlsruhe-Durlach
  w63209118:[0xecd4aa,0xc79986,0x564f49,0xf2eee3,'arcade'],  // Baden-Baden
  w233827347:[0xf9f4ed,0xb87763,0x544d46,0xebe1ca,'arcade'], // Rastatt
  w641540751:[0xd2b395,0xe9ded0,0x5e5953,0x646560,'hall'],   // Heilbronn Hbf
  w318089987:[0xdbd4c3,0xe7d5ac,0x746e64,0xad8754,'hall'],   // Pforzheim Hbf
  w852156821:[0xdfd5c7,0xcac0a6,0x746e64,0x72654e,'office'],
  w101930414:[0xb88b70,0xdcd9cc,0x716963,0x535f5b,'hall'],   // Bruchsal
  w46738643:[0x9d553e,0x733d32,0x4c4540,0x5e3028,'brick'],  // Achern
  w64797649:[0xe8e5d7,0x995c46,0xa95d3c,0x643a2c,'timber'], // Bad Herrenalb
  w177943991:[0xceb797,0xb9986c,0x915136,0x6a4833,'pointed'], // Bad Wimpfen
  w32887874:[0xe8c476,0x965e50,0x57524e,0x5a3830,'arcade'], // Bad Wildbad
  w88956305:[0xfffcf4,0xb4a07e,0x985442,0x663e2d,'arcade'], // Eppingen
  w45355781:[0xc2aa99,0xa38b79,0x554b44,0xf2ebd8,'arcade'], // Neckarsulm
  w191000550:[0xcab79a,0xb49b7b,0x62574c,0x64493c,'arcade'], // Öhringen
  w142429379:[0xf4d6ce,0xa69174,0x75463b,0xeee7d7,'historic'], // Bad Rappenau
  w1110681813:[0xf0e8d8,0xb3a38a,0x5d4d44,0xe0d4c5,'arcade'], // Sinsheim
  w180708768:[0xeab888,0xb57851,0x675954,0xeee8da,'brick'], // Germersheim
  w52033217:[0xeee9da,0xcab28c,0xa35232,0xd6c6b7,'historic'], // Wörth
  w104128315:[0xe2dfd8,0x997c78,0x6c6260,0x525755,'office'], // Lauffen
  w37516141:[0x575258,0x9a6c58,0x745044,0xe6e1d6,'office'], // Eutingen im Gäu
  w172283024:[0xecd4a3,0xba8d68,0x7d4d36,0xe4e0ce,'historic'], // Weingarten
  w37132490:[0xc39c76,0xa27b56,0x594d43,0xe2d6c3,'arcade'], // Kochendorf
  w92430796:[0xc67c62,0xc3a77c,0x514c46,0xf6f1e4,'brick'], // Schwaigern
  w88280572:[0xd4ac7d,0xaf865c,0x644638,0x46342a,'arcade'], // Weinsberg
  w51366586:[0xd4cab4,0xa99171,0x7d4835,0x56493a,'tavern'],
  w39166641:[0xf0ebe1,0xb99c89,0x675448,0xeee8da,'historic'], // Bühl
  w192888869:[0xd2bc9e,0x946852,0x81533a,0xe9e5d6,'historic'],
  w48442435:[0xcdb89e,0xc9b49a,0x74645c,0x675e55,'office'], // Bad Friedrichshall
  w55837897:[0xc5ac91,0x90725d,0x5f5853,0x5e544b,'office'],
  w87421730:[0xc19d80,0x916345,0x704830,0x774329,'hall'],
  w707021106:[0xc3a88d,0x8c644b,0x704830,0x70422d,'office'],
  w707021107:[0xc8ad90,0x916345,0x704830,0x774329,'office'],
  w208757644:[0xe5cc92,0xba8e64,0x84432e,0x654130,'historic'],
  w126610664:[0xe3c98f,0xb98964,0x84432e,0x654130,'historic'],
  w202894040:[0xcbcbc0,0x858377,0x5b5750,0x525b5b,'office'],
  w201876062:[0xe0dac9,0x857a64,0x5b5750,0x525b5b,'office'],
  w258936442:[0xe6dbb9,0x977662,0x9e5e3e,0x635043,'albtal'],
  w111743996:[0xe7d5ad,0x996c4e,0x9a583b,0x5d4939,'albtal'],
  w111748305:[0xedd28d,0xaa774e,0xad5335,0x63402c,'albtal'],
  w288830448:[0xf0dfbb,0x93654e,0x9e5d3c,0x5e4431,'albtal'],
  w289411229:[0xe5d6b8,0x956c59,0x915538,0x624430,'albtal'],
  w32568176:[0xe6d9bb,0x966048,0x9c5e43,0x684431,'sandstone'],
  w410655188:[0xd2c29f,0x826149,0x805034,0xe9dacb,'forest'],
  w304059066:[0xdfc9a5,0x866043,0x815438,0xf2e5d0,'forest'],
  w120833249:[0xdbcab0,0x86634c,0x8e573d,0xf0e3ce,'forest'],
  w323117359:[0xd9bf9f,0x995d42,0x84563d,0xe8ded2,'historic'],
  w530629552:[0xe0d5c1,0x9e5839,0x834f35,0xede6de,'historic'],
  w27436133:[0xf1dfbc,0xa17958,0x9c5c38,0x664737,'historic']
}
const secondary=new Set(['w852156821','w126610664','w404374889','w707021106','w707021107',
                         'DEBW_0010004V5x4','DEBW_0010005cGrj'])
const generic=[
  [0xe3d3b6,0xad8668,0x89543b,0xeee8dc,'historic'],
  [0xd9c19c,0x976755,0x774636,0x744d36,'historic'],
  [0xe5dcc9,0xb39678,0x745144,0x6d5e51,'historic'],
  [0xcbb89c,0x987b62,0x604c40,0xede9d7,'historic']
]
const hexColor=(color,fallback)=>/^#[0-9a-f]{6}$/i.test(color)?color:fallback
export function facadeStyle(m){
  const key=m.osm[0]||m.lod2[0]
  const [plaster,stone,tiles,frame,kind]=finishes[key]||generic[(m.vertices.length+m.walls.length)%generic.length]
  return {key,wall:hexColor(m.color,plaster),stone,roof:hexColor(m.roof,tiles),frame,kind,
    flat:0x736e65,gutter:0x5a5750,overhang:kind==='albtal'?.65:kind==='timber'||kind==='forest'?.48:.31,
    secondary:secondary.has(key),levels:Number(m.levels)||0}
}

// Work in a facade's own frame. Positive depth always faces outwards.
function wallFrame(batch,a,b,h){
  const width=Math.hypot(b[0]-a[0],b[2]-a[2])
  const dx=(b[0]-a[0])/width,dz=(b[2]-a[2])/width
  function at(u,y,d=0){return [a[0]+u*dx-d*dz,y,a[2]+u*dz+d*dx]}
  function rect(x,y,w,h,d,c,mat=S.matte){
    const l=x-w*.5,r=x+w*.5,b=y-h*.5,t=y+h*.5
    batch.quad(at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),c,mat)
  }
  // Extruded profiles have no back face against the surveyed wall.
  function ledge(x,y,w,h,d,c,mat=S.concrete,back=.009){
    const l=x-w*.5,r=x+w*.5,b=y-h*.5,t=y+h*.5
    const L=at(l,b,d),R=at(r,b,d),T=at(r,t,d),U=at(l,t,d)
    const p=at(l,b,back),q=at(r,b,back),s=at(r,t,back),v=at(l,t,back)
    batch.quad(L,R,T,U,c,mat)
    batch.quad(U,T,s,v,c,mat)
    batch.quad(p,q,R,L,tint(c,.73),mat)
    batch.quad(p,L,U,v,c,mat)
    batch.quad(R,q,s,T,c,mat)
  }
  return {batch,width,height:h,at,rect,ledge,yaw:Math.atan2(-dz,dx)}
}

function arch(f,x,top,r,s,glass,lit){
  const {at,batch}=f,pointed=s.kind==='pointed'
  const step=Math.PI/12
  const raised=(k,w)=>top+w*(Math.sin(k*step)+(pointed?.54*(1-Math.abs(Math.cos(k*step))):0))
  const p=(k,w,d)=>at(x+w*Math.cos(step*k),raised(k,w),d)
  const center=at(x,top,.048)
  for(let i=0;i<12;i++){
    const a=p(i,r,.048),b=p(i+1,r,.048)
    batch.fan([center,a,b],glass,lit?S.light:S.window)
    batch.quad(p(i,r,.102),p(i,r+.145,.102),p(i+1,r+.145,.102),
               p(i+1,r,.102),tint(s.stone,(i+1)%3?.98:.89),S.concrete)
    batch.quad(a,p(i,r,.102),p(i+1,r,.102),b,tint(s.stone,.55))
    if(i===3||i===6||i===9){
      const theta=i*step
      const x0=.016*Math.sin(theta),y0=.016*Math.cos(theta)
      const u=x+r*Math.cos(theta),y=raised(i,r)
      batch.quad(at(x-x0,top+y0,.071),at(x+x0,top-y0,.071),
                 at(u+x0,y-y0,.071),at(u-x0,y+y0,.071),s.frame)
    }
  }
}

function opening(f,s,x,base,span,width,door,curve,lit){
  const {rect,ledge}=f
  const ground=base===0
  const sill=door?.1:base+(ground?.81:.73)
  const outer=Math.min(base+span-.52,sill+(curve?(door?4.12:3.37):door?3.37:ground?2.7:2.13))
  const top=outer-(curve?width*(s.kind==='pointed'?.78:.5):0)
  const h=top-sill
  if(h<.54)return
  const y=(sill+top)*.5
  const glass=lit?(door?0xc19459:0xa1875d):(door?0x22313a:0x243138)
  const mat=lit?S.light:S.window
  const trim=s.kind==='office'?0x777d7a:s.stone
  const dark=tint(trim,.53)
  rect(x,y,width+.32,h+.22,.028,trim,S.concrete)
  rect(x,y,width+.04,h+.06,.043,0x302a25)
  rect(x,y,width,h,.048,glass,mat)
  if(curve){
    arch(f,x,top,width/2,s,glass,lit)
    const apex=top+width*(s.kind==='pointed'?.77:.5)
    ledge(x,apex+.059,.182,.198,.126,tint(trim,1.14))
    for(const side of [-1,1])ledge(x+side*(width*.5+.07),top,.23,.112,.143,trim)
  }else{
    ledge(x,top+.087,width+.38,.135,.133,trim)
    if(s.kind==='arcade' || s.kind==='pointed'){
      ledge(x,top+.188,width+.55,.068,.181,tint(trim,1.12))
      for(const side of [-1,1])rect(x+side*(width/2+.102),y,.026,h,.106,tint(trim,1.28))
    }
  }
  for(const side of [-1,1]){
    const q=x+side*(width*.5+.073)
    rect(q,y,.141,h,.096,trim,S.concrete)
    f.batch.quad(f.at(q-side*.07,sill,.096),f.at(q-side*.07,top,.096),
                 f.at(q-side*.07,top,.05),f.at(q-side*.07,sill,.05),dark)
    rect(x+side*(width*.5-.026),y,.052,h,.067,s.frame,S.paint)
  }
  const rail=top-Math.min(.53,h*.24)
  rect(x,y,.056,h,.068,s.frame,S.paint)
  rect(x,rail,width,.067,.069,s.frame,S.paint)
  rect(x,top-.036,width,.072,.076,s.frame)
  if(!door){
    ledge(x,sill-.067,width+.36,.137,.17,trim)
    rect(x,sill+.034,width,.068,.071,s.frame)
    if(s.kind==='timber' || s.kind==='brick')rect(x,y-.07,width,.037,.069,s.frame)
  }else{
    rect(x,sill+.115,width,.23,.069,s.frame,S.steel)
    for(const side of [-1,1])ledge(x+side*.095,1.14,.033,.41,.13,0x998e76,S.steel,.053)
  }
}

function overDoor(f,s,x,width,h,available){
  if(available<.22 || h<2.9)return
  const y=Math.min(h-.42,3.16)
  const shade=Math.min(available,.91)
  f.ledge(x,y,width,.111,shade,s.gutter,S.steel)
  f.ledge(x,y+.051,width+.04,.063,shade+.016,0xa49981,S.steel,.06)
  for(const side of [-1,1]){
    const u=x+side*width*.38
    f.batch.bar(f.at(u,y-.61,.085),f.at(u,y-.04,shade*.82),.026,s.gutter,S.steel,4)
  }
  const lamp=Math.min(1.14,width*.63)*.5
  f.batch.quad(f.at(x-lamp,y-.062,shade*.59-.065),f.at(x+lamp,y-.062,shade*.59-.065),
               f.at(x+lamp,y-.062,shade*.59+.065),f.at(x-lamp,y-.062,shade*.59+.065),0xffedc2,S.light)
}

function signage(root,f,s,name,x=f.width*.5,elevation){
  if(typeof document==='undefined' || f.width<2 || f.height<2.6)return
  const hallSign=s.kind==='hall',tavern=s.kind==='tavern'
  const label=name.replace(/ (?:ZOB\/Bahnhof|Bahnhof(?:\/ZOB)?|Bf\.)$/,'')
  const h=hallSign?.77:tavern?.38:.5
  const w=Math.min(f.width-.39,Math.max(1.7,(label.length*.49+1)*h))
  const y=Math.min(f.height-.33,elevation??(hallSign?4.04:s.kind==='arcade'?4.44:3.72))
  const texture=canvas(Math.round(84*w/h),84,(ctx,width,height)=>{
    ctx.fillStyle=tavern?'#4c3021':'#102650'
    ctx.fillRect(0,0,width,height)
    ctx.fillStyle='#f7f5eb'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font=tavern?'bold 57px Georgia':'610 57px Inter, Arial'
    ctx.fillText(label,width/2,height*.52,width-38)
  })
  f.ledge(x,y,w+.05,h+.05,.295,0x22262a,S.steel)
  decal(root,texture,f.at(x,y,.301),w,h,f.yaw,0,false)
}

// The low link at Bad Herrenalb has timber cross-bracing, in contrast to
// the plastered, taller wings. The facade span comes from the survey.
function timberLink(f,s,doors){
  const n=Math.max(2,Math.round(f.width/2.63)),bay=f.width/n
  const y=Math.min(f.height-.28,3.37)
  f.rect(f.width/2,(y+.38)/2,f.width,y-.38,.027,0x483a31)
  for(let i=0;i<n;i++){
    const x=(i+.5)*bay
    const l=x-bay/2+.07,r=x+bay/2-.07
    f.rect(x,1.61,bay-.19,2.38,.034,0x202c2e,S.window)
    if(!doors.some(d=>Math.abs(x-d)<bay/2)){
      for(const pair of [[l,r],[r,l]]){
        f.batch.bar(f.at(pair[0],.49,.129),f.at(pair[1],y-.15,.129),.073,s.frame,S.matte,4)
      }
    }
    f.ledge(l,1.65,.151,3.3,.178,s.frame)
    f.batch.bar(f.at(l+.056,2.43,.107),f.at(l+.63,3.19,.107),.08,s.frame,S.matte,4)
  }
  f.ledge(f.width/2,y-.073,f.width,.167,.195,s.frame)
  f.ledge(f.width/2,y+.005,f.width,.049,.20,tint(s.stone,1.31))
}

// The frontage of the Achern tower alternates groups of four windows with
// a narrow central bay. The clock moves with the service time.
function achern(f,s,doors,forecourt){
  const {width:w,height:h}=f
  const pitch=h/3
  for(let level=0;level<3;level++){
    const base=level*pitch
    for(const side of [-1,1]){
      const x=w*(.5+side*.291)
      if(!level && doors.some(d=>Math.abs(d-x)<2.06))continue
      const l=level?base+.94:.5,top=base+pitch-.89
      f.ledge(x,l-.072,3.23,.113,.135,s.stone)
      f.rect(x,(top+l)/2,3.14,top-l,.04,0x3f261c)
      for(let j=0;j<4;j++)f.rect(x+(j-1.5)*.748,(top+l)/2,.674,top-l-.114,.061,0x26373e,S.window)
    }
    if(level)opening(f,s,w*.5,base,pitch,.788,false,false,false)
  }
  for(const x of [w*.383,w*.617])f.ledge(x,h*.49,.16,h*.98,.125,s.stone)
  if(forecourt){
    f.ledge(w/2,h+.17,2.07,1.52,.46,s.wall,S.concrete,-.14)
    f.ledge(w/2,h+.971,2.14,.083,.50,s.gutter,S.steel,-.19)
    f.batch.clock(f.at,w/2,h+.27,.98)
  }
}

function trim(f,s,levels,ground){
  const {rect,ledge,width:w,height:h}=f
  const band=mix(tint(s.stone,1),tint(0x6a6158,1),.44)
  rect(w/2,.345,w,.69,.011,band,S.concrete)
  rect(w/2,.088,w,.176,.015,tint(band,.69),S.concrete)
  if(w<.85 || h<2.1)return
  if(s.kind==='forest' && levels>1){
    rect(w/2,(h+ground)/2,w,h-ground,.015,0x76513a)
    for(let y=ground+.155;y<h-.06;y+=.154)rect(w/2,y,w,.026,.021,0x4e392b)
  }
  if(s.kind==='sandstone'){
    rect(w/2,(ground+.69)/2,w,ground-.69,.013,tint(s.stone,1.21))
    for(let y=.74;y<ground-.1;y+=.37)rect(w/2,y,w,.022,.021,tint(s.stone,.91))
  }
  if(s.kind==='albtal'){
    for(let x=.32;x<w-.16;x+=.71){
      ledge(x,h-.16,.132,.148,.48,0x6a4830)
      f.batch.bar(f.at(x,h-.42,.045),f.at(x,h-.17,.362),.058,0x60412d,S.matte,4)
    }
  }
  ledge(w/2,h-.22,w,.15,.108,tint(s.stone,.86))
  if(s.kind!=='office'){
    for(let i=1;i<levels;i++){
      const y=ground+(h-ground)*(i-1)/(levels-1)
      ledge(w/2,y-.04,w,.14,.124,s.stone)
      rect(w/2,y-.162,w,.113,.016,tint(s.wall,.76))
    }
    for(let y=.76;s.kind==='historic' && y<ground-.2;y+=.37){
      rect(w/2,y,w,.014,.017,tint(s.wall,.78),S.concrete)
    }
    if(w>2.65){
      for(const side of [-1,1]){
        const x=side<0?.195:w-.195
        rect(x,h/2,.31,h,.023,s.stone,S.concrete)
        if(s.kind==='arcade'||s.kind==='pointed'){
          for(let y=.92,k=0;y<ground-.31;y+=.414,k++){
            rect(x,y,k%2?.319:.385,.373,.027,tint(s.stone,k%2?.95:1.04),S.concrete)
          }
          ledge(x,.43,.42,.23,.14,s.stone)
          ledge(x,ground-.33,.433,.15,.135,s.stone)
        }
        if(s.kind==='timber'){
          f.batch.bar(f.at(x,.64,.057),f.at(x,h-.16,.057),.065,0x624437,S.matte,4)
        }
      }
    }
  }
  if(w>5.8){
    f.batch.bar(f.at(.23,.18,.129),f.at(.23,h-.14,.129),.056,s.gutter,S.steel,5)
  }
}

// Bad Wimpfen's neo-Gothic stepped parapets sit in front of the two
// steeply pitched gables. Keep the ridge, slope and width of each LoD2 face.
function steppedGables(batch,m,points,s){
  for(let i=0;i<m.eaves.length;i+=3){
    const a=points[m.eaves[i]],b=points[m.eaves[i+1]]
    const dy=b[1]-a[1]
    if(Math.max(a[1],b[1])<12 || Math.abs(dy)<2.7)continue
    const f=wallFrame(batch,a,b,Math.max(a[1],b[1]))
    const n=Math.max(2,Math.round(Math.abs(dy)/.691))
    const step=f.width/n
    for(let k=0;k<n;k++){
      const v=a[1]+dy*k/n,u=v+dy/n,top=Math.max(v,u)+.21,low=Math.min(v,u)-.26
      const x=(k+.5)*step
      f.ledge(x,(top+low)/2,step,top-low,.43,s.wall,S.concrete,-.156)
      f.ledge(x,top+.035,step+.036,.074,.474,s.stone,S.concrete,-.181)
      f.ledge(x,top-.109,step-.04,.038,.449,tint(s.stone,.87))
    }
  }
}

export function addFronts(batch,root,m,points,s){
  if(s.kind==='pointed')steppedGables(batch,m,points,s)
  const durlach=s.key==='w33354672'
  // Bruchsal's first six inferred openings lie inside the curved tower.
  const firstUpper=s.key==='w101930414'?6*3:0
  for(let i=firstUpper;!durlach && i<m.upper.length;i+=3){
    if(s.key==='w233827347' && i>=4*3)continue // Both decorative central gables are hand framed.
    if(s.key==='w180708768' && i>=6&&i<15)continue // North wing over the old platform arcade.
    const a=points[m.upper[i]],b=points[m.upper[i+1]],h=m.upper[i+2]/100
    const f=wallFrame(batch,a,b,h)
    if(f.width>.39)opening(f,s,f.width/2,a[1],h,f.width,false,false,false)
  }
  for(let i=0;i<m.facades.length;i++){
    const [a,b,height,entries]=m.facades[i]
    const f=wallFrame(batch,points[a],points[b],height/100)
    const {width:w,height:h}=f
    const doors=entries.map(d=>Math.max(.69,Math.min(w-.69,d/100)))
    if(durlach){
      durlachFront(root,f,s,i,doors,signage)
      continue
    }
    if(modernFront(root,f,i,doors,signage,s,m.name,points,wallFrame))continue
    if(historicFront(root,f,i,doors,signage,s,m,points,wallFrame))continue
    if(regionalFront(root,f,i,doors,signage,s,m,points,wallFrame))continue
    const front=i===m.front
    const levels=Math.max(1,Math.min(Math.floor(h/2.85),
      s.kind==='brick'?3:
      s.kind==='pointed'?2:
      s.kind==='arcade' && h<7.2 && w>14?1:
      s.levels&&s.levels>=Math.round(h/5.6)?s.levels:Math.round(h/3.89)))
    const ground=levels>1?Math.min(h/levels*1.12,h-(levels-1)*2.85):h
    trim(f,s,levels,ground)
    if(w<1.6 || h<2.35)continue
    if(front && !doors.length && !m.entranceNodes.length && !m.former && !s.secondary){
      doors.push(w/2)
    }
    if(s.kind==='timber'&&w>12&&h<5)timberLink(f,s,doors)
    else if(s.kind==='brick' && w>11.8 && w<12.5 && h>10)achern(f,s,doors,!front)
    else{
      const bayWidth=s.kind==='office'?2.67:s.kind==='brick'?2.47:3.13
      const bays=Math.max(1,Math.round((w-.65)/bayWidth))
      const bay=(w-.36)/bays
      const width=Math.min(bay*.58,s.kind==='office'?1.68:1.33)
      const curve=(s.kind==='arcade'||s.kind==='pointed'||s.kind==='albtal') && ground>3.63
      for(let j=0;j<bays;j++){
        const x=.18+(j+.5)*bay
        for(let l=0;l<levels;l++){
          if(!l && doors.some(d=>Math.abs(x-d)<width/2+1.12))continue
          const upper=levels>1?(h-ground)/(levels-1):0
          const base=l===0?0:ground+(l-1)*upper
          const lit=(i*17+l*7+j*11+m.vertices.length)%13<2
          opening(f,s,x,base,l?upper:ground,width,false,!l&&curve,lit)
        }
      }
    }
    for(const x of doors){
      const size=Math.min(1.79,1.8*Math.min(x,w-x))
      const archDoor=(s.kind==='arcade'||s.kind==='pointed') && ground>4.04
      opening(f,s,x,0,ground,size,true,archDoor,!m.former)
      if(!m.former && !archDoor){
        overDoor(f,s,x,Math.min(size+.74,2*Math.min(x,w-x)),h,m.clearance/100-2.32)
      }
    }
    if(front && !m.former && !s.secondary)signage(root,f,s,m.name)
  }
}

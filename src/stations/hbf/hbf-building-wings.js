import { S } from '../../rendering/geometry.js'
import { H, face, stone, slate } from './hbf-building-surfaces.js'

const jamb=0xbaa98e,paint=0xedece2,shadow=0x433f39,bronze=0x504b42
const office=[0x24303a,0x40525c,0x2d414e,0x677278,0x3e4544]

// Keep the opening clear. A second sheet immediately behind the pane can
// share the same depth value when seen from a distant track.
function frameRim(b,x,y,z,w,h,borderX,borderY,color){
  for(const s of [-1,1]){
    face(b,x+s*(w+borderX)*.5,y,z,borderX,h,color)
    face(b,x,y+s*(h+borderY)*.5,z,w+2*borderX,borderY,color)
  }
}

// Local elevation with a reveal. Glazing is behind the stonework and
// the deeper outer sash casts a shadow on the finer interior divisions.
function sash({b,f},x,bottom,top,width,index,tall=false,door=false){
  const y=(bottom+top)/2,h=top-bottom,frame=door?bronze:paint
  const inner=width-.14,light=tall?H.hall:H.office
  frameRim(b,x,y,-.094,inner,h-.12,.12,.1,shadow)
  face(f,x,y,-.094,inner,h-.12,tall?0x283642:office[index%office.length],light)
  for(const s of [-1,1]){
    const u=x+s*(width*.5+.083)
    f.box(u,y,-.073,.176,h+.26,.33,jamb,H.stone)
    b.box(u-s*.118,y,-.064,.067,h,.088,frame)
    b.box(u+s*.087,y,.074,.054,h+.3,.085,0xe3cfaa)
    b.box(x+s*inner/6,y,-.045,.076,h-.06,.063,frame)
  }
  for(const v of [top,bottom]){
    b.box(x,v,-.079,width,.088,.088,frame)
    b.box(x,v+(v===top?.09:-.095),.005,width+.48,.162,.31,0xcbbb9e)
  }
  for(let i=1;i<6;i+=2)face(b,x+inner*(i/6-.5),y,-.043,.03,h-.12,frame)
  const rows=tall?9:4
  for(let j=1;j<rows;j++){
    const v=bottom+h*j/rows
    if(j%3===0 || j===rows-1)b.box(x,v,-.039,inner,.065,.067,frame)
    else face(b,x,v,-.036,inner,.026,frame)
  }
  if(door){
    b.box(x,.235,-.015,width,.26,.061,bronze)
    b.box(x,1.34,-.03,.076,2.52,.092,bronze)
    for(const s of [-1,1])b.box(x+s*.115,1.21,.05,.046,.52,.085,0xa18b69,S.steel)
    b.box(x,.143,.225,width+.34,.11,.5,0xa69783)
  }
}

function dormer({b,f},x,i){
  // Shallow, individually flashed shed roofs project from the mansard.
  const w=2.06,side=0x574c45
  for(const s of [-1,1]){
    const u=x+s*w*.5
    b.quad([u,8.62,.345],[u,8.62,.07],[u,10.06,-.72],[u,10.02,.345],side)
  }
  frameRim(b,x,9.297,.347,w-.37,1.035,.185,.234,0x413837)
  b.quad([x-1.21,10.045,.65],[x+1.21,10.045,.65],
    [x+1.21,10.19,-.84],[x-1.21,10.19,-.84],0x78615a)
  b.box(x,9.986,.622,2.42,.126,.112,0x473b37)
  frameRim(b,x,9.297,.347,1.54,.91,.075,.0625,paint)
  face(f,x,9.297,.347,1.54,.91,office[i%office.length],H.office)
  for(const s of [-1,1])b.box(x+s*.261,9.297,.406,.065,.93,.055,paint)
  face(b,x,9.31,.418,1.54,.034,paint)
  b.box(x,8.772,.415,1.81,.062,.157,0x8c8173)
}

function wing(ctx,side){
  const {b,f,signs}=ctx,west=side>0
  const end=west?62.5:61.78
  const center=side*(end+14.45)/2,length=end-14.45
  // The door wall is recessed behind the two pavilions. Continue the
  // landing along both wings to meet the paving of Bahnhofplatz.
  const apron=west?4.8:3.72
  f.box(center,.039,apron/2-.09,length+.08,.162,apron+.18,0xbdb7a9,H.paving)
  // Historic cornice at 8.5 m, above a single high waiting room on the
  // east side and two storeys of smaller offices under the west mansard.
  f.box(side*(end+9.04)/2,4.115,-6.53,end-9.04,8.53,12.6,stone)
  f.box(center,7.53,-.115,length,1.04,.264,stone)
  f.box(center,.375,-.14,length,.93,.27,0xb4a38c)
  for(const [y,h,depth,c] of [[.28,.43,.325,0x8c7f6d],[.62,.073,.38,0xc0ad93],
    [7.825,.077,.32,jamb],[7.956,.154,.39,0xd4c19e],[8.143,.223,.48,0xe7d3af],
    [8.294,.096,.61,0xbda989],[8.411,.15,.78,0xe6d6ba],[8.536,.113,.84,0x71706a]]){
    b.box(center,y,.025,length+.12,h,depth,c)
  }
  for(let i=0;i<11;i++){
    const pitch=west?4.22:4.20,x=side*((west?15.68:16.45)+i*pitch)
    const tall=!west&&i<8
    const door=west?(i===5||i===6||i===9):i===8
    const left=Math.max(14.45,Math.abs(x)-pitch/2)
    const right=i===10?end:Math.abs(x)+pitch/2
    const mid=side*(left+right)/2
    const width=tall?1.98:2.08
    for(const s of [-1,1]){
      const start=Math.abs(x)+s*(width/2+.16),stop=s===-1?left:right
      if((stop-start)*s>.012)f.box(side*(start+stop)/2,3.985,-.121,Math.abs(stop-start),8,.302,stone)
    }
    if(tall)sash(ctx,x,.94,6.99,width,i,true)
    else{
      f.box(mid,4.07,-.127,right-left,1.99,.275,stone)
      sash(ctx,x,5.08,6.99,width,i+1)
      sash(ctx,x,door?.2:.94,3.08,width,i+3,false,door)
      if(west&&i===5){
        b.box(x+pitch/2,2.94,.18,4.36,.448,.17,0x0d1523)
        signs.add('secondary',x+pitch/2,2.94,.273,4.26,.385)
      }
    }
    dormer(ctx,x,i)
    if(i===3||i===8||i===10){
      const drain=x+side*(i===10?2.54:2.03)
      b.bar([drain,.14,.208],[drain,8.48,.208],.074,0x6a6256,S.matte,7)
      for(const y of [.5,2.3,4.5,6.7,8.06])b.box(drain,y,.169,.185,.046,.21,0x514c44)
    }
  }
}

// Hip sections run inwards from the front eave. Splitting at the centre
// keeps the roof clear of the leaded glass and the entrance gable.
function mansard({b,f},side){
  const end=side>0?62.5:61.78
  const profiles=[[8.5,.36,0,14.18],[10.61,-.77,1.07,11.67],[14.98,-6.2,6.9,5.67]]
  for(let i=1;i<profiles.length;i++){
    const points=([y,z,d,x])=>[
      [x*side,y,z],[(end-d)*side,y,z],[(end-d)*side,y,-12.76-z],[x*side,y,-12.76-z]
    ]
    const prev=points(profiles[i-1]),next=points(profiles[i])
    for(let k=0;k<3;k++){
      f.quad(prev[k],prev[k+1],next[k+1],next[k],i===1?0x564744:slate,H.roof)
      if(k===0)b.bar(next[k],next[k+1],.047,0x352f2d,S.matte,5)
    }
    b.bar(prev[1],next[1],.069,0x463d39,S.matte,6)
  }
  const x=side*(end-6.9+5.67)/2
  b.box(x,14.961,-6.38,end-6.9-5.67,.11,.44,0x463e39)
  // Snow rails and short uprights along the break of the mansard.
  for(const height of [10.686,10.847])b.box(side*(end+10.98)/2,height,-.731,end-13.32,.031,.042,0x494442)
  for(let u=12.18;u<end-1.29;u+=.364)face(b,side*u,10.725,-.706,.026,.267,0x514b49)
  b.box(side*end,8.245,-6.38,.73,.45,13.43,0xe6d1ac)
  for(let i=0;i<3;i++){
    const z=-2.35-i*4.05
    for(const y of [2.05,6.02]){
      const edge=side*(end+.045)
      b.box(edge,y,z,.12,2.21,2.32,jamb)
      b.box(edge+side*.074,y,z,.08,1.98,2.05,paint)
      f.box(edge+side*.13,y,z,.026,1.82,1.91,office[i],H.office)
      for(const t of [-1,1])b.box(edge+side*.17,y,z+t*.31,.052,1.84,.069,paint)
      for(const v of [-.42,0,.42])b.box(edge+side*.177,y+v,z,.064,.041,1.94,paint)
      b.box(edge+side*.1,y-1.068,z,.34,.123,2.44,0xd9c8ac)
    }
  }
}

function taxiRoof({b,glass}){
  // OSM 290064422, west side. The cantilever returns around the end wall.
  for(const x of [14.55,63.96])b.box(x,3.58,2.41,.148,.22,4.91,bronze)
  for(const z of [.08,2.31,4.73])b.box(39.25,3.53,z,49.57,.196,.149,bronze)
  for(let j=0;j<=32;j++){
    const x=14.55+j*49.41/32
    b.box(x,3.61,2.42,.084,.173,4.8,bronze)
    if(j%4===0){
      b.bar([x,4.62,.087],[x,3.62,4.59],.036,0x69625b,S.steel,5)
      b.box(x,3.33,2.65,.081,.071,2.42,0xfff1cc,S.light)
    }
  }
  glass.quad([14.54,3.63,.02],[14.54,3.63,4.77],[64,3.63,4.77],[64,3.63,.02],0x7f9fa2,S.window)
  glass.quad([62.52,3.63,.02],[64,3.63,.02],[64,3.63,-3.82],[62.52,3.63,-3.82],0x7f9fa2,S.window)
  b.box(63.96,3.57,-1.89,.145,.22,3.86,bronze)
}

// Two glass roofs over rooms off the cross hall. The limits are the edges
// of the LoD2 roof planes, with glazing from OSM 365161088 and 286662003.
function roofLight({f,b},x1,x2,z1,z2,h,peak){
  const rim=[[x1,h,z1],[x1,h,z2],[x2,h,z2],[x2,h,z1]]
  const point=[(x1+x2)/2,peak,(z1+z2)/2]
  for(let i=0;i<4;i++){
    const a=rim[i],c=rim[(i+1)%4]
    f.fan([a,c,point],0x758e97,H.office)
    b.bar(a,point,.072,0x646e6d,S.steel,4)
    // Keep the glazing bars just above the plane of the glass.
    const at=(u,v)=>a.map((e,k)=>(e*(1-u)+c[k]*u)*(1-v)+v*point[k]+(k===1?.034:0))
    const panes=Math.round(Math.hypot(a[0]-c[0],a[2]-c[2])/1.5)
    for(let j=1;j<panes;j++){
      const u=j/panes
      b.quad(at(u-.004,0),at(u+.004,0),at(u+.004,.93),at(u-.004,.93),0x526364)
    }
    for(const v of [.005,.33,.66])b.bar(at(0,v),at(1,v),.048,0x646e6d,S.steel,4)
  }
}

// The roof ridge of the entrance hall continues to the back wall. The
// adjoining canopy on the platform is already present in the city tile.
function rearGable({b,f}){
  const mid=2.3,z=-44.1,eave=10.36,peak=15.93
  for(const s of [-1,1]){
    const x=mid+12.85*s
    f.fan([[mid,eave,z],[x,eave,z],[mid,peak,z]],stone)
    f.quad([mid,peak,z],[x,eave,z],[x,eave,-32.1],[mid,peak,-21.84],slate,H.roof)
    b.bar([mid,peak,z],[x,eave,z],.081,0x524c44,S.matte,5)
  }
  // The glass barrel roof behind the building meets an 18 m wide fanlight
  // (OSM 366921105). Divide its arched head into equal vertical lights.
  const x=-.29,span=8.91,base=6.316,iron=0x535f5b
  const arc=i=>[x+span*Math.cos(i*Math.PI/20),base+6.721*Math.sin(i*Math.PI/20),z-.045]
  f.fan(Array.from({length:21},(_,i)=>arc(i)),0x394652,H.hall)
  for(let i=0;i<20;i++)b.bar(arc(i),arc(i+1),.093,iron,S.matte,4)
  for(let i=-6;i<=6;i++){
    const u=i/7,h=6.721*Math.sqrt(1-u*u)
    face(b,x+u*span,base+h/2,z-.066,.087,h,iron)
  }
  for(const v of [0,1.71,3.39,5.08])face(b,x,base+v,z-.078,
    2*span*Math.sqrt(1-(v/6.721)**2),.114,iron)
  for(let i=-3;i<=3;i++){
    const u=x+i*2.56
    b.box(u,3.414,z-.061,2.526,5.64,.148,0x5c5952)
    face(f,u,3.417,z-.152,2.26,5.29,0x253343,H.office)
    face(b,u,3.417,z-.184,.094,5.307,paint)
    for(const v of [1.32,3.32,4.83])face(b,u,v,z-.188,2.34,.101,paint)
  }
  b.box(x,6.209,z-.093,18.55,.238,.47,0xc0ad8e)
}

// Rail-facing volumes from the LoD2 outline, rounded to the nearest 0.1 m.
// The rear wings follow the platform boundary, including the western notch.
function rear(ctx){
  const {f,b,signs}=ctx
  function block(x1,x2,z1,z2,eave,ridge,along=false){
    const w=x2-x1,d=z2-z1,x=(x1+x2)/2,z=(z1+z2)/2
    f.box(x,eave/2-.08,z,w,eave+.16,d,0xc9b99d)
    if(ridge<=eave)return
    const span=along?w:d,length=along?d:w
    const point=(u,y,v)=>along?[x+v,y,z+u]:[x+u,y,z+v]
    const peak=length/2-Math.min(span*.45,length*.34)
    for(const s of [-1,1]){
      const a=point(-length/2,eave,s*span/2),c=point(length/2,eave,s*span/2)
      f.quad(a,c,point(peak,ridge,0),point(-peak,ridge,0),slate,H.roof)
      f.fan([point(s*length/2,eave,-span/2),point(s*length/2,eave,span/2),
        point(s*peak,ridge,0)],slate,H.roof)
    }
  }
  block(-75.7,-48.8,-24.2,-13.9,8.52,13.8)
  block(-61.78,-48.8,-14,-12.52,8.38,0)
  block(-48.8,-33.9,-44.04,-12.78,10.36,15.93,true)
  block(-33.9,-25.9,-44.04,-32.1,10.36,15.93,true)
  block(-25.9,-10.6,-44.1,-32.1,5.14,0)
  block(-10.55,15.15,-44.1,-32.1,10.36,0)
  rearGable(ctx)
  block(15.15,26.8,-44.2,-32.1,4.95,0)
  roofLight(ctx,15.15,26.8,-44.2,-32.1,4.95,8.35)
  block(26.8,62.5,-44.31,-32.1,10.36,15.93)
  block(62.5,76.2,-44.35,-35.15,11.4,12.65)
  block(62.5,76.13,-25.2,-12.63,8.62,0)
  block(47,62.5,-35.2,-12.7,10.36,15.93,true)
  block(39.67,47,-32.1,-12.78,6.1,0)
  roofLight(ctx,39.67,47,-32.1,-12.78,6.1,10.32)
  // Cross hall. Leave the space below the barrel vault open to the doors.
  const arch=(x,a)=>[x,7.54+8.39*Math.sin(a),-21.87+10.23*Math.cos(a)]
  for(let i=0;i<14;i++){
    const a=i*Math.PI/14,c=(i+1)*Math.PI/14
    f.quad(arch(-33.9,a),arch(39.67,a),arch(39.67,c),arch(-33.9,c),slate,H.roof)
    b.fan([arch(39.67,a),arch(39.67,c),[39.67,7.54,-21.87]],0x907f69)
  }
  f.box(39.52,3.71,-21.87,.29,7.66,20.46,stone)
  f.box(2.885,4.27,-32,73.57,8.7,.22,0x8c7762)
  for(const [x,z,count,levels=[2.12,6.03]] of [[-75.7,-13.9,3],[62.5,-12.63,3],[-48.8,-44.04,5],
    [-25,-44.1,3,[2.64]],[9.44,-44.1,1],[16.4,-44.2,2,[2.64]],
    [26.8,-44.31,8],[62.5,-44.35,3]]){
    const s=z<-30?-1:1
    for(let i=0;i<count;i++)for(const y of levels){
      const u=x+(i+.5)*4.41+(x===26.8&&i===0?1.08:0)
      face(b,u,y,z+s*.037,2.05,2.11,paint)
      face(f,u,y,z+s*.066,1.89,1.98,office[i%5],H.office)
      face(b,u,y,z+s*.089,.082,1.99,paint)
      face(b,u,y+.21,z+s*.094,1.9,.063,paint)
    }
  }
  // OSM 2791070836 opens onto the platform from the Bahnhofsmission.
  b.box(27.84,2.046,-44.477,1.46,2.652,.121,bronze)
  face(f,27.84,2.192,-44.55,1.253,2.079,0x3e5361,H.office)
  b.box(27.84,3.587,-44.47,3.026,.441,.31,0x14203c)
  signs.add('mission',27.84,3.587,-44.635,2.955,.395,Math.PI)
}

export function addWings(ctx){
  for(const side of [-1,1]){
    wing(ctx,side)
    mansard(ctx,side)
  }
  taxiRoof(ctx)
  rear(ctx)
}

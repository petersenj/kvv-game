import { S, decal } from '../../rendering/geometry.js'
import { seatedRider } from '../../passengers/passengers.js'
import { sprintDoors } from '../vehicle-layout.js'
import { sides, length, end, samples, trim, frost, seal, steel, scarlet, sill } from './sprint-parts.js'

const wood=0xb48b62, light=0xf9f3e7, wall=0xe0e5e6
function rider(b,x,z,d,index){
  const start=b.attr.length
  seatedRider(b,x,z,d*Math.PI/2,index)
  for(let i=start+3;i<b.attr.length;i+=4)if(b.attr[i]===S.matte)b.attr[i]=S.cab
}

// A rounded moulded seat back with a headrest, contrasting piping and a
// separate shell, all in the static cabin batch.
function chair(b,x,z,d,aisle){
  const point=(u,y,v)=>[x+u,y,z+v*d]
  const shell=(profile,color)=>{
    b.loft(profile.map(([h,q,w,depth])=>[
      point(-w,h,q),point(-w+.025,h,q-depth),point(w-.025,h,q-depth),
      point(w,h,q),point(w-.021,h,q+depth),point(-w+.021,h,q+depth)
    ]),color,S.cab)
  }
  shell([[.732,-.199,.204,.063],[.826,-.21,.227,.072],[1.028,-.232,.225,.082],
    [1.451,-.286,.215,.066],[1.572,-.294,.188,.054],[1.598,-.285,.143,.019]],0x586673)
  shell([[.756,-.167,.182,.061],[.916,-.148,.201,.061],[1.035,-.165,.195,.068],
    [1.295,-.214,.196,.061],[1.401,-.224,.156,.051]],0x193445)
  shell([[1.33,-.218,.16,.053],[1.363,-.219,.192,.066],[1.528,-.241,.18,.068],
    [1.566,-.247,.162,.043],[1.579,-.251,.146,.009]],0xa71b35)
  b.box(x,.773,z,.414,.123,.425,0x263e50,S.cab)
  b.box(x,.808,z+d*.205,.414,.042,.023,0x4a6171,S.cab)
  b.box(x,.585,z,.096,.292,.191,steel,S.steel)
  b.box(x,.45,z,.207,.04,.303,trim,S.cab)
  b.box(x,1.148,z-d*.321,.312,.329,.024,0x344551,S.cab)
  b.box(x,1.152,z-d*.336,.288,.293,.01,0x81909a,S.cab)
  b.box(x,1.302,z-d*.349,.069,.021,.015,0x2d3945,S.cab)
  b.box(x,1.192,z-d*.347,.251,.008,.01,steel,S.steel)
  for(const s of sides){
    b.box(...point(.203*s,.967,.001),.039,.061,.356,0x303f4b,S.cab)
    b.box(...point(.203*s,.997,.001),.036,.016,.334,wood,S.cab)
  }
  if(aisle){
    const u=-Math.sign(x)
    b.bar(point(u*.174,1.38,-.275),point(u*.221,1.47,-.28),.012,steel,S.steel,6)
    b.bar(point(u*.221,1.47,-.28),point(u*.211,1.589,-.28),.014,steel,S.steel,6)
    b.bar(point(u*.211,1.589,-.28),point(u*.089,1.559,-.28),.013,steel,S.steel,6)
  }
}
function cab(b,glass,tail){
  const z=v=>tail?length-v:v
  // Raised driving seat and footwell above each end bogie.
  b.box(0,.873,z(2.917),2.223,.169,2.642,0x222e3b,S.cab)
  b.box(0,1.591,z(4.211),2.49,2.253,.151,0x374555,S.cab)
  b.box(0,2.762,z(3.683),2.206,.174,1.011,0x374555,S.cab)
  b.box(0,1.416,z(1.953),1.908,.279,.881,trim,S.cab)
  b.box(0,1.569,z(1.974),1.854,.059,.823,0x55626a,S.cab)
  b.box(0,1.656,z(2.119),1.163,.165,.19,seal,S.rubber)
  for(const d of sides){
    b.box(d*.912,1.318,z(2.409),.244,.262,.826,0x46525d,S.cab)
    b.box(d*.343,1.702,z(2.223),.329,.162,.018,0x366273,S.window)
    b.box(d*.613,1.551,z(2.142),.213,.114,.348,trim,S.cab)
    b.bar([d*.497,1.584,z(2.278)],[d*.497,1.715,z(2.326)],.015,steel,S.steel)
    b.bar([d*.42,1.718,z(2.329)],[d*.57,1.718,z(2.329)],.024,seal,S.rubber)
    b.box(d*.841,2.672,z(3.671),.047,.018,.85,0xcad3d6,S.light)
    b.box(d*.743,1.738,z(4.117),.498,1.371,.029,0x293342,S.cab)
    b.bar([d*.619,1.018,z(4.051)],[d*.619,2.538,z(4.051)],.026,steel,S.steel)
  }
  b.box(0,1.554,z(4.109),.734,1.735,.044,0x51616d,S.cab)
  b.panel(0,1.925,z(4.077),.558,.84,.093,0x1b2b35,S.window)
  b.box(0,1.216,z(2.899),.137,.517,.273,steel,S.steel)
  b.box(0,1.318,z(2.922),.521,.115,.451,trim,S.cab)
  b.box(0,1.623,z(3.164),.513,.581,.112,0x273440,S.cab)
  b.sphere(0,1.998,z(3.158),.206,.159,.079,trim,S.cab)
  // Smooth bulkheads and a single closed vestibule door on the salon face.
  b.box(0,1.538,z(4.318),2.44,2.217,.063,wall,S.cab)
  b.box(0,1.491,z(4.36),.774,2.113,.058,0x4a5d6b,S.cab)
  b.panel(0,1.829,z(4.398),.622,.981,.099,0x172b37,S.glass)
  b.box(.264,1.273,z(4.432),.157,.034,.045,steel,S.steel)
  for(const d of sides){
    b.box(d*.83,1.54,z(4.368),.677,2.174,.031,wood,S.cab)
    b.box(d*.83,1.145,z(4.389),.687,.019,.012,light,S.cab)
    b.box(d*.83,.543,z(4.387),.688,.188,.041,trim,S.cab)
    b.box(d*.83,2.501,z(4.392),.688,.026,.045,0xffddb4,S.light)
    b.bar([d*.531,.477,z(4.433)],[d*.531,2.491,z(4.433)],.02,steel,S.steel)
  }
}

function entrance(b,g,z){
  const dir=z<10?1:-1
  for(const d of sides){
    const x=d*.912
    b.box(x,sill+.006,z,.74,.011,1.44,0x85909b,S.cab)
    b.box(1.196*d,sill+.012,z,.072,.013,1.368,0xf5c63a,S.cab)
    for(let i=0;i<5;i++){
      b.box((1.081+i*.016)*d,sill+.014,z,.006,.007,1.343,0x465260,S.cab)
    }
    const u=z+.824*dir
    b.box(d*.897,.585,u,.596,.307,.094,0x586b77,S.cab)
    b.box(d*.882,.756,u,.587,.036,.107,steel,S.steel)
    const sheet=(x,y)=>[d*x,y,u]
    g.fan([sheet(.602,.775),sheet(1.181,.775),sheet(1.181,2.209),sheet(.702,2.209),
      sheet(.603,2.11)],0x6a8388,S.window)
    b.bar(sheet(.608,.746),sheet(.608,2.433),.019,steel,S.steel)
    b.bar(sheet(.608,2.432),sheet(1.152,2.433),.019,steel,S.steel)
    b.bar(sheet(.609,1.012),sheet(1.179,1.012),.019,steel,S.steel)
    b.bar(sheet(.608,1.097),sheet(.608,1.614),.022,scarlet,S.cab)
    b.box(.868*d,1.11,u-dir*.029,.413,.023,.014,0xdbe7ed,S.cab)
    b.box(.868*d,1.153,u-dir*.029,.413,.011,.014,0xdbe7ed,S.cab)
  }
}
export function sprintSalon(car,b,g,display,traffic){
  const span=length-2*end
  b.box(0,sill-.059,10,2.483,.118,span,0x566774,S.cab)
  b.box(.164,sill+.002,10,.702,.005,span,0x293b4c,S.cab)
  b.box(0,2.782,10,2.442,.148,span,wall,S.cab)
  for(const d of sides){
    b.box(.164+d*.349,sill+.006,10,.013,.009,span,0xb69c72,S.cab)
    b.box(d*.508,2.664,10,.176,.077,span,0x42545f,S.cab)
    b.box(d*.508,2.621,10,.111,.011,span-.1,light,S.light)
    b.box(d*1.16,2.571,10,.089,.222,span,wall,S.cab)
    b.quad([d*.586,2.648,end],[d*1.151,2.487,end],[d*1.151,2.487,length-end],[d*.586,2.648,length-end],wall,S.cab)
    b.box(d*.982,2.272,10,.433,.049,7.892,0xadb9c4,S.cab)
    b.box(d*.767,2.293,10,.053,.085,7.879,wood,S.cab)
    b.box(d*.824,2.239,10,.028,.022,7.826,0xffefcf,S.light)
    b.box(d*1.172,1.307,10,.093,.069,8.059,wood,S.cab)
    b.box(d*1.124,1.273,10,.015,.021,8.063,steel,S.steel)
    b.box(d*1.171,.516,10,.08,.173,8.059,trim,S.cab)
    b.bar([d*.611,2.432,4.417],[d*.611,2.432,15.583],.018,steel,S.steel)
    for(const z of [6.039,8.042,10,11.958,13.961]){
      b.box(d*.937,2.363,z,.364,.146,.036,0x758594,S.cab)
      b.bar([d*.762,2.31,z],[d*.764,2.546,z],.017,steel,S.steel)
      b.bar([d*.612,2.433,z],[d*.748,2.458,z],.017,steel,S.steel)
    }
  }
  for(const y of samples(9,a=>4.551+a*10.898)){
    b.box(0,2.695,y,.771,.029,1.183,0xc9d2d7,S.cab)
    b.box(0,2.68,y,.647,.009,.981,0xdbe2e4,S.cab)
    b.box(0,2.669,y+.474,.619,.017,.024,steel,S.cab)
  }
  for(const z of sprintDoors)entrance(b,g,z)
  for(const tail of [false,true])cab(b,g,tail)
  if(traffic)return
  for(let i=0;i<8;i++){
    const d=i<4?1:-1,z=10+(i-3.5)*.949
    for(const x of [-.923,-.446,.912]){
      chair(b,x,z,d,x>-.8)
      if((x<-.8&&(i===1||i===5))||(x>0&&(i===3||i===6))){
        rider(b,x,z-d*.052,d,[0,3,4,0,6,9,10,8][i])
      }
    }
  }
  for(const d of sides){
    const z=10+d*3.072
    b.box(0,2.391,z,1.119,.371,.086,seal,S.cab)
    b.box(0,2.195,z,1.042,.016,.082,steel,S.steel)
    b.box(0,2.186,z,.686,.009,.074,frost,S.light)
    for(const s of sides){
      b.bar([.423*s,2.578,z],[.423*s,2.68,z],.021,steel,S.steel)
      decal(car,display,[0,2.394,z+s*.046],1.061,.298,s<0?Math.PI:0,0,false)
    }
  }
}

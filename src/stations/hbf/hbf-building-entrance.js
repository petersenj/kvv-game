import { S } from '../../rendering/geometry.js'
import { H, face, stone } from './hbf-building-surfaces.js'

const dark=0x302e2c,iron=0x424844,steel=0x7d817c,aluminium=0xbeb9ac
const shadow=0x49453f,cap=0xc9b498
const pavilionX=11.11,pavilionWidth=6.86,depth=5.56

// Each block above the lockers has a cornice of deeply folded stone
// leaves. The same row turns the corner on each side of the entrance.
function frieze(f,x,z,ux,uz,step,count){
  // Sections through half a leaf, from foot to tip. The carved folds run
  // along these changing profiles and close over the top of the parapet.
  const profile=[[6.45,.027,-.119],[6.58,.121,.058],[6.834,.283,.114],
    [7.14,.296,.127],[7.395,.272,.144],[7.609,.138,.162],
    [7.79,.042,.181],[7.851,.023,.163],[7.678,.023,-.168]]
  for(let i=0;i<count;i++){
    const vertex=(u,y,d,c,flute)=>{
      const a=(i+.5+u)*step
      // Fractional part carries the distance across the fluting, in cuts.
      f.vertex([x+a*ux-d*uz,y,z+a*uz+d*ux],c,H.frieze+flute/12)
    }
    const curl=(u,y,r,depth)=>{
      const base=f.p.length/3,segments=10
      vertex(u,y,depth,0xc3ac88,.3)
      for(let k=0;k<segments;k++){
        const a=k*Math.PI*2/segments
        vertex(u+r*Math.cos(a)/step,y+r*Math.sin(a),depth-.101,0xb19c79,3.54)
        f.idx.push(base,base+1+k,base+1+(k+1)%segments)
      }
    }
    for(const s of [-1,1]){
      for(let j=0;j<profile.length;j++){
        const [y,r,d]=profile[j],top=j>=profile.length-2
        const base=f.p.length/3
        vertex(0,y,d*.8,0xc2ad8d,.51)
        vertex(s*r*.45,y,d*.44,0xd1bb99,1.23)
        vertex(s*r*.84,y,d*.55,0x927c60,2.1)
        vertex(s*r,y,d,0xbba581,3.15)
        vertex(s*(r+.048),y,d*.89,0xe2ceac,4.27)
        vertex(s*.359,y+(top?.028:0),d*.68,0xa49074,7.61)
        // Mitre the ends so the relief closes around both outside corners.
        const corner=(s<0?i===0:i===count-1)&&s*uz>=0
        const edge=.5+(corner?(.048+d*.55)/step:0)
        vertex(s*edge,y-(top?.072:0),d*.55,0xc3ae87,8.52)
        if(j)for(let k=0;k<6;k++){
          const a=base+k
          f.idx.push(a-7,a-6,a+1,a-7,a+1,a)
        }
      }
      for(let j=0;j<4;j++)curl(s*.388,6.844+j*.208,.11,.179)
      curl(s*.272,7.744,.139,.211)
    }
    if(!i)curl(-.487,7.737,.084,.173)
    curl(.487,7.737,.084,.173)
  }
}

export function addPavilionFriezes(f){
  for(const s of [-1,1]){
    const cx=s*pavilionX,w=pavilionWidth
    frieze(f,cx-w/2,depth+.048,1,0,w/5,5)
    for(const a of [-1,1])frieze(f,cx+a*(w/2+.048),a>0?depth:0,0,-a,depth/4,4)
  }
}

function pavilion({b,f,signs},s){
  const cx=s*pavilionX,w=pavilionWidth
  f.box(cx,5.344,depth/2,w,4.746,depth,stone,H.portico)
  f.box(cx,7.259,depth/2,w+.07,.833,depth+.07,cap,H.portico)
  f.box(cx,7.691,depth/2,w-.14,.091,depth-.14,0x776b5a)
  for(const a of [-1,1]){
    const x=cx+a*(w/2-1.144)
    f.box(x,1.422,depth-.198,2.29,3.126,.396,stone,H.portico)
    f.box(x,.253,depth-.226,2.29,.561,.527,0xa18e77,H.portico)
    // The passages around the lockers remain open on both sides.
    for(const [z,d] of [[.565,1.13],[4.548,1.272]]){
      f.box(cx+a*(w/2-.203),1.42,z,.406,3.125,d,stone,H.portico)
    }
  }
  b.box(cx,2.96,2.76,w-.42,.08,4.93,0x7b705a)
  b.box(cx,2.901,3.79,1.6,.035,.109,0xffedcd,S.light)
  b.box(cx,2.797,5.349,2.336,.372,.295,0x1d242f)
  signs.add('lockers',cx,2.793,5.506,2.24,.281)
  b.box(cx,1.421,.579,5.166,2.761,.871,0x514f53)
  for(let i=0;i<8;i++){
    const u=cx+(i-3.5)*.623
    for(let j=0;j<3;j++){
      const y=.604+j*.79
      face(b,u,y,1.029,.595,.751,(i+j)%3===1?0x7f3159:0xad4461)
      face(b,u+.187,y+.214,1.04,.111,.184,0xd1cacc)
      face(b,u+.187,y+.225,1.056,.059,.054,0x302931)
      face(b,u-.179,y+.23,1.049,.155,.069,0xe9e5db)
    }
  }
  b.box(cx,2.654,1.051,4.9,.079,.102,0xffe6ca,S.light)
  b.box(cx,.116,3.27,w-.4,.083,4.61,0x827565,S.concrete)
  // Shallow circular plug holes in the individual limestone courses.
  for(let j=0;j<7;j++){
    for(let i=-2;i<=2;i++){
      const x=cx+i*1.262+(j%2?.28:-.24),y=3.339+j*.45
      b.fan(Array.from({length:7},(_,k)=>[x+.028*Math.cos(k*.898),y+.028*Math.sin(k*.898),depth+.01]),0x95836d)
    }
  }
}

// The five pairs of swinging doors are 2.23 m clear. Three pairs are open
// towards the hall. Both the outside frames and the glazed leaves are 3-D.
function doors({b,f,glass,signs}){
  const lintel=2.846
  f.box(0,(4.46+lintel)/2,-.302,29.04,4.46-lintel,.604,stone)
  for(const s of [-1,1])f.box(s*10.896,1.343,-.3,7.248,3.006,.6,stone)
  for(let i=-2;i<=2;i++){
    const x=i*3.077
    if(i<2){
      const u=x+1.5385
      f.box(u,1.34,-.3,.842,3.012,.6,stone)
      if(Math.abs(u)>3){
        b.box(u,1.414,.078,.598,2.403,.156,0x275487)
        signs.add('info',u,2.386,.172,.56,.211)
        face(b,u,1.965,.167,.505,.683,0xf1eee1,S.light)
        for(let k=0;k<7;k++){
          const v=1.742+k*.074
          face(b,u,v,.178,.427,.021,k%2?0x829589:0x6889a1)
          face(b,u-.2+.064*k,1.958,.192,.019,.532,0x778679)
        }
        b.box(u,.322,.16,.608,.081,.083,aluminium,S.steel)
      }
    }
    b.box(x,lintel-.109,-.067,2.243,.218,.204,iron)
    b.box(x,lintel-.212,.045,2.15,.029,.041,0xe9f1fb,S.light)
    b.box(x,.143,-.06,2.243,.05,.403,aluminium,S.steel)
    for(const s of [-1,1]){
      const hinge=x+s*1.068
      b.box(hinge,1.451,-.157,.102,2.687,.208,iron)
      const angle=Math.abs(i)<2?1.39:0,dx=-Math.cos(angle)*s,dz=-Math.sin(angle)
      const p=(u,y,offset=0)=>[hinge+dx*u+s*dz*offset,y,-.132+dz*u-s*dx*offset]
      const panel=(obj,u,v,a,c,col,surface=0,d=0)=>obj.quad(
        p(u,a,d),p(v,a,d),p(v,c,d),p(u,c,d),col,surface)
      panel(glass,.03,1.047,.287,2.584,0x566370,S.window)
      panel(b,.02,1.052,.168,.363,iron)
      panel(b,.02,1.052,2.542,2.643,iron)
      panel(b,.515,.572,.35,2.58,iron)
      for(const y of [.812,1.43,2.054])panel(b,.035,1.038,y,y+.057,iron)
      for(const u of [.067,1.004])panel(b,u-.048,u+.048,.222,2.612,iron)
      b.bar(p(.904,.832,.064),p(.904,1.447,.064),.024,0xbfb8a6,S.steel,5)
      for(const y of [.834,1.445])b.bar(p(.904,y),p(.904,y,.077),.024,steel,S.steel,5)
    }
  }
  b.box(0,3.417,.088,9.37,.899,.085,shadow)
  signs.add('welcome',0,3.417,.145,9.31,.853)
}

// OSM 288499792 and 288499791. The snack counter faces the centre doors
// and shares its back wall with DB Information, further into the hall.
function counter({b,signs,glass}){
  const x=-.245,z=-3.55
  for(const s of [-1,1]){
    b.box(x+s*1.521,1.529,z-3.162,.08,2.791,6.324,0xb7af9c)
    b.box(x+s*1.511,1.543,z,.079,2.81,.083,steel,S.steel)
  }
  b.box(x,2.786,z-3.17,3.15,.326,6.45,0x4f4d45)
  b.box(x,1.591,z-2.384,2.978,2.864,.116,0x715741)
  b.box(x,.636,z-.252,3.077,.959,.526,0x734731)
  b.box(x,1.151,z-.285,3.171,.082,.695,0xbca276)
  b.box(x,.687,z+.021,2.968,.81,.079,0xba7936)
  for(let i=0;i<5;i++){
    const u=x+(i-2)*.571
    face(b,u,.698,z+.082,.534,.752,i%2?0xf9bd47:0xffefe0,S.light)
    face(b,u,.78,z+.096,.455,.348,i%2?0x8c3324:0xad663a)
    face(b,u,.489,z+.098,.32,.061,0x61513d)
    face(b,u,2.256,z-2.314,.518,.667,0xffe6b4,S.light)
    for(let k=0;k<5;k++)face(b,u,2.413-k*.074,z-2.299,.386,.023,0xd19351)
  }
  b.box(x,2.586,z-.276,3.055,.061,.551,0xfff1d8,S.light)
  b.box(x,1.207,z-1.771,2.96,.622,.71,0xe8c78b,S.light)
  b.box(x+1.052,1.797,z-.745,.719,1.32,.594,0x46525b)
  face(b,x+1.052,1.812,z-.437,.632,1.123,0xd7eaf0,S.light)
  for(let row=0;row<3;row++){
    for(let i=0;i<5;i++)face(b,x+.813+.119*i,1.485+.344*row,z-.426,.087,.248,
      [0x953c2d,0x396586,0x38544b,0xb57039][(i+row)%4])
  }
  glass.quad([x-1.465,1.203,z],[x+.61,1.203,z],[x+.61,1.66,z-.096],
    [x-1.465,1.66,z-.096],0x758697,S.window)
  b.box(x-.427,1.673,z-.122,2.126,.04,.113,steel,S.steel)
  signs.add('counter',x,2.792,z+.069,1.737,.295)
  signs.add('info',x,2.792,z-6.421,1.802,.308,Math.PI)
}

function informationBoards({b,signs}){
  for(const s of [-1,1]){
    const x=5.84*s,z=-16.72
    for(const a of [-1,1])b.box(x+a*1.66,1.222,z,.07,2.141,.089,aluminium,S.steel)
    b.box(x,1.647,z,3.357,1.352,.148,steel)
    b.box(x,2.305,z,3.422,.062,.264,0xffebc2,S.light)
    for(let i=-1;i<=1;i++){
      const u=x+i*1.108
      face(b,u,1.548,z+.086,1.001,1.008,i===-1?0xe9ece8:0xe8b631,S.light)
      signs.add('info',u,2.139,z+.088,1.018,.162)
      for(let row=0;row<9;row++)face(b,u,1.92-row*.092,z+.093,.903,.012,0x786551)
    }
  }
}

function concourse({b,f,signs}){
  // A short view into the longitudinal vault through the open leaves.
  // The receiving hall is 18 m across, with a 14 m clear crown.
  b.box(0,.098,-15.58,18.16,.116,31.43,0x918576,S.concrete)
  for(const s of [-1,1]){
    f.box(s*9.15,2.404,-8.5,.4,5.29,16.3,0xba9e80)
    b.box(s*8.886,4.78,-8.49,.245,.31,16.34,0x8e7962)
  }
  const vault=(a,r,z)=>[r*Math.cos(a*Math.PI/16),5.03+Math.sin(a*Math.PI/16)*r,z]
  for(let j=0;j<16;j++){
    b.quad(vault(j,9,-.265),vault(j+1,9,-.265),vault(j+1,9,-16.88),vault(j,9,-16.88),0xac977e)
    for(const z of [-3.32,-8.35,-13.38]){
      b.quad(vault(j,8.84,z),vault(j+1,8.84,z),vault(j+1,8.84,z-.35),vault(j,8.84,z-.35),0x6a594a)
      b.quad(vault(j,9,z),vault(j+1,9,z),vault(j+1,8.84,z),vault(j,8.84,z),0xdecaac)
    }
  }
  for(const z of [-5.68,-11.31,-28.2]){
    for(const s of [-1,1]){
      b.box(s*7.9,2.417,z,.74,4.73,.85,0xb49f87)
      b.box(s*7.9,4.674,z,1.18,.52,1.29,0xcfb998)
      b.box(s*7.9,.562,z,.911,.82,.993,0x705e50)
      b.box(s*6.79,4.157,z,.366,.154,1.57,0xffe4aa,S.light)
      b.box(s*3.9,5.14,z,.3,.135,2.61,0xffefcf,S.light)
    }
  }
  // The blue double departures board spans the rail-side passage.
  for(let i=-2;i<=2;i++){
    const x=i*2.914
    face(b,x,1.646,-31.81,2.485,2.967,0x292f33)
    face(b,x,1.659,-31.788,2.18,2.767,i%2?0x72818a:0xc5b5a2,S.light)
    for(const s of [-1,1])face(b,x+s*.652,1.51,-31.776,.122,2.463,0x574e44)
  }
  for(const s of [-1,1]){
    b.box(3.43*s,4.873,-31.61,6.797,3.61,.251,0x111a26)
    for(let j=0;j<8;j++){
      const v=3.331+j*.376
      face(b,s*3.43,v,-31.441,6.516,.337,0x2a5c9d,S.light)
      for(const u of [-2.73,-1.02,1.457,2.882]){
        face(b,s*3.43+u,v,-31.429,Math.abs(u)<2?1.686:.5,.124,0xbcd8ed,S.light)
      }
    }
    for(let j=0;j<3;j++){
      const z=-2.83-j*4.039
      b.box(s*8.199,1.716,z,.244,3.052,3.812,0xb29970,S.light)
      b.box(s*7.981,3.225,z,.233,.158,3.748,0xffe5b7,S.light)
      for(let k=0;k<5;k++){
        b.box(s*7.944,1.214+k*.339,z,.211,.12,3.65,0x593a29)
        // Only the coloured spines are visible between the wooden shelves.
        // The entire display sits behind the two outer glazed doors.
        for(let n=0;n<8;n++){
          const color=[0xb93c26,0x2a5e82,0x456145,0xd8bc80,0x78483c][(j+k+n)%5]
          const x=s*7.914,y=1.27+k*.339,v=z+1.485-n*.417
          b.quad([x,y,v-.186],[x,y,v+.186],[x,y+.228,v+.186],[x,y+.228,v-.186],color)
        }
      }
    }
  }
  for(const x of [3.24,5.08])b.box(x,4.223,-12.88,.038,3.184,.038,steel)
  b.box(4.16,2.477,-12.88,2.927,.469,.165,0x14203c)
  signs.add('tracks',4.16,2.477,-12.79,2.891,.411)
}

function columnSign(b,x,y,z){
  // Enamel stopping restriction fixed to the roof support.
  for(const [d,r,c] of [[0,.307,0xf5ebdf],[.009,.288,0xc92d2e],[.018,.219,0x18448c]]){
    b.fan(Array.from({length:24},(_,j)=>{
      const a=j*Math.PI/12
      return [x+r*Math.cos(a),y+r*Math.sin(a),z+d]
    }),c,S.bright)
  }
  for(const s of [-1,1]){
    const p=(u,v)=>[x+u-v,y+s*(u+v),z+.025]
    b.quad(p(-.157,-.025),p(.157,-.025),p(.157,.025),p(-.157,.025),0xd92d2f,S.bright)
  }
  b.box(x,y-.499,z-.018,.591,.352,.074,aluminium)
  face(b,x,y-.499,z+.026,.539,.312,0xdacdb9)
  for(let i=0;i<5;i++)face(b,x,y-.403-i*.049,z+.031,i%2?.331:.423,.016,dark)
}

function canopy({b,f,glass,signs}){
  // OSM 174961662. The six separate glazed ridges and two square columns
  // below their forward ends were mapped as distinct building parts.
  const front=21.52,back=.046,half=7.685
  const y=4.478,rise=.954,z0=.47,z1=17.88,bay=1.908
  const eave=3*bay
  f.box(0,.049,front/2,2*half,.15,front,0xbeb9ac,H.paving)
  b.box(0,y-.139,(z1+front)/2,2*half,.277,front-z1,iron)
  b.box(0,y-.148,(back+z0)/2,2*half,.281,z0-back,iron)
  for(let i=-16;i<=16;i++)b.box(i*.452,y-.292,(z1+front)/2,.038,.045,front-z1,0x6d7169)
  for(const s of [-1,1]){
    const x=s*(eave+half)/2
    b.box(x,y-.138,(z1+z0)/2,half-eave,.277,z1-z0,iron)
    for(const u of [half-.23,half-.615,half-1.01,half-1.415]){
      b.box(s*u,y-.29,10.691,.043,.066,21.2,0x252928)
    }
    for(const z of [2.28,7.23,12.18,17.14]){
      b.box(s*6.61,y-.357,z,.124,.058,3.88,0xe7f4f3,S.light)
      b.box(s*5.25,y-.321,z,.091,.057,3.46,0xfff4db,S.light)
    }
    b.box(s*half,y-.129,(front+back)/2,.172,.51,front-back,dark)
    b.box(s*half,y+.04,(front+back)/2,.246,.146,front-back,0x564f45)
    b.box(s*eave,y-.205,(z1+z0)/2,.143,.61,z1-z0,iron)
    const col=s*5.987
    b.box(col,2.064,17.58,.448,4.198,.448,0x33413d)
    b.box(col,.386,17.58,.497,.611,.498,0x242d29)
    b.box(col,4.04,17.58,.563,.272,.565,0x48544d)
    for(const t of [-1,1])b.box(col+t*.196,2.246,17.817,.033,3.325,.039,0x6b7469)
    columnSign(b,col,s<0?2.846:3.526,17.891)
    // Double-faced illuminated cubes are mounted outside the two columns.
    const cx=s*7.175,cz=17.41,cy=3.635
    b.box(cx,cy,cz,.698,.698,.698,0xf5f2e7,S.light)
    b.box(cx,cy+.451,cz,.221,.236,.214,0x464945)
    for(let k=0;k<4;k++){
      const a=k*Math.PI/2
      signs.add('db',cx+.355*Math.sin(a),cy,cz+.355*Math.cos(a),.685,.663,a)
    }
  }
  for(const [v,h,d,c] of [[-.267,.087,.266,0x252a29],[-.118,.21,.169,iron],
    [.013,.092,.29,0x656159],[.104,.094,.176,0x2d302e]]){
    b.box(0,y+v,front,2*half+.28,h,d,c)
  }
  for(const z of [z0,4.85,9.21,13.55,z1]){
    b.box(0,y-.197,z,11.62,.35,.163,iron)
    b.box(0,y-.378,z,11.84,.045,.243,steel)
  }
  for(let i=0;i<=6;i++){
    const x=(i-3)*bay
    b.box(x,y-.102,(z0+z1)/2,.102,.193,z1-z0,steel)
    if(i===6)break
    const mid=x+bay/2
    b.box(mid,y+rise,(z0+z1)/2,.066,.059,z1-z0,aluminium)
    for(const u of [x,x+bay]){
      glass.quad([u,y,z0],[mid,y+rise,z0],[mid,y+rise,z1],[u,y,z1],0xb8c9ca,S.window)
      for(let j=0;j<=16;j++){
        const z=z0+(z1-z0)*j/16
        b.quad([u,y,z-.022],[mid,y+rise,z-.022],[mid,y+rise,z+.022],[u,y,z+.022],aluminium)
      }
      b.bar([u,y,z1],[mid,y+rise,z1],.042,aluminium,S.steel,5)
    }
    f.fan([[x,y,z1],[x+bay,y,z1],[mid,y+rise,z1]],0x8296a2,H.office)
    b.box(mid,y+rise*.5,z1,.055,rise,.055,steel)
    for(let j=1;j<=7;j++){
      const u=x+j*bay/8,h=rise*(1-Math.abs(j-4)/4)
      face(b,u,y+h/2,z1+.022,.017,h,0xa7b0b1)
    }
  }
  b.box(0,3.695,17.767,6.392,.654,.213,0x111a25)
  for(const s of [-1,1])b.box(2.64*s,4.061,17.757,.055,.281,.06,steel)
  signs.add('station',0,3.695,17.881,6.296,.594)
  signs.add('station',0,3.695,17.655,6.296,.594,Math.PI)
}

export function addEntrance(ctx){
  for(const s of [-1,1])pavilion(ctx,s)
  doors(ctx)
  concourse(ctx)
  counter(ctx)
  informationBoards(ctx)
  canopy(ctx)
}

import { BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial } from 'three'
import { Batch,S,canvas } from '../rendering/geometry.js'
import { trainFollower } from './train-running.js'

// Three-section regional EMU. Two paint schemes share the same body tooling.
// Dimensions are in metres from the leading coupler of each end car.
export const lengths=[20.25,14.5,20.25],pitch=.5
const black=0x101820,rim=0x444c53,alloy=0x9ca6a9
const schemes={
  bw:{skin:0xe9ebed,mask:0xffbd00,door:0xffbd00,trim:0xffc300,serial:384},
  red:{skin:0xc51723,mask:0xcf1826,door:0xe8ecee,trim:0xe7eaec,serial:529}
}

function board(g,code,name){
  g.fillStyle='#101612';g.fillRect(0,0,768,112)
  g.fillStyle='#ffc45d';g.font='600 82px Barlow, sans-serif'
  g.textAlign='center';g.textBaseline='middle'
  g.shadowColor='#ff9800';g.shadowBlur=6
  g.fillText(code+'  '+name,384,52,730)
  g.shadowBlur=0;g.fillStyle='rgba(20,10,5,.44)'
  for(let i=0;i<112;i+=5)g.fillRect(0,i,768,1)
  for(let i=0;i<768;i+=5)g.fillRect(i,0,1,112)
}

// One texture holds the destination, vehicle number, operator and cycle
// markings. Each end needs only one draw for all of its exterior lettering.
function graphics(type,index,length){
  const map=canvas(1024,512,g=>{
    const bw=type==='bw',ink=bw?'#23292b':'#f7f9fb'
    g.fillStyle=ink
    g.textAlign='center';g.font='880 53px Inter'
    g.fillText('REGIO',896,67)
    g.font='580 43px Barlow';g.fillText('1440 '+(schemes[type].serial+index),896,128)
    g.save()
    g.transform(1,0,-.17,1,65,0);g.textAlign='left'
    g.font='850 105px Inter'
    g.fillText('REGIO',6,279,362)
    g.fillStyle=bw?'#efa912':'#fff'
    g.font='650 95px Inter';g.fillText('BW',371,279,143)
    g.restore()
    g.fillStyle=ink;g.textAlign='center';g.font='540 29px Inter'
    g.fillText('Regionalverkehr Baden-Württemberg',283,319,523)
    g.strokeStyle=bw?'#bd8a10':'#ffffff';g.lineWidth=12
    for(const x of [683,918]){
      g.beginPath();g.arc(x,338,77,0,Math.PI*2);g.stroke()
    }
    g.beginPath()
    for(const [x,y] of [[683,338],[759,233],[861,233],[794,338],[683,338],
      [794,338],[740,194],[700,194]])g.lineTo(x,y)
    g.moveTo(918,338);g.lineTo(839,190);g.lineTo(876,190);g.stroke()
    g.fillStyle='#eeeef1';g.font='600 35px Barlow'
    g.fillText('94 80 1 440 '+(schemes[type].serial+index)+'-0   D-REGIO',264,415)
    g.fillText('160    R + Mg      '+length+',0 m     12,7 t',264,460)
  })
  const material=new MeshBasicMaterial({map,side:DoubleSide,transparent:true,depthWrite:false})
  const update=(code,name)=>{
    board(map.image.getContext('2d'),code,name)
    map.needsUpdate=true
  }
  function apply(parent,face){
    const points=[],uv=[],indices=[]
    function patch(x,y,w,h,point){
      for(let i=0;i<=10;i++){
        const n=points.length/3
        for(let j=0;j<=1;j++){
          points.push(...point(i/10-.5,.5-j))
          uv.push((x+w*i/10)/1024,1-(y+h*j)/512)
        }
        if(i)indices.push(n-2,n-1,n,n-1,n,n+1)
      }
    }
    patch(0,0,767,112,(u,v)=>face(-u*1.516,3.319+v*.176,.029))
    patch(768,0,256,158,(u,v)=>face(-u*.612,1.457+v*.395,.024))
    for(const d of [-1,1]){
      const side=(w,h,x,y,z)=>(u,v)=>[d*x,y+v*h,z-d*u*w]
      patch(0,164,571,170,side(1.48,.427,1.393,1.156,5.868))
      patch(0,375,546,109,side(1.013,.167,1.336,.477,5.859))
      patch(585,166,438,279,side(1.083,.674,1.389,1.181,9.779))
      patch(0,0,767,112,side(1.327,.197,1.393,2.733,8.16))
    }
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(points,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    const mesh=new Mesh(geometry,material)
    mesh.renderOrder=3;parent.add(mesh)
  }
  return {apply,update}
}

function nose(b,glass,parent,paint,tail,labels){
  // Height / depth / width of the glass / width of the coloured mask.
  // The tapered side fairings and the raked windscreen share their vertices.
  const profile=[
    [.255,.95,.56,.67],[.34,.83,.57,.67],[.65,.726,.59,.69],
    [.76,.685,.59,.7],[1.08,.64,.59,.72],[1.16,.616,.44,.735],
    [1.32,.592,.39,.78],[1.6,.59,.411,.865],[1.76,.618,.51,.941],
    [1.87,.639,.594,.987],[2.015,.71,.649,1.027],
    [2.41,.917,.771,1.08],[2.94,1.21,.935,1.126],
    [3.16,1.34,.985,1.143],[3.46,1.536,1.004,1.184],
    [3.57,1.635,.993,1.201],[3.68,1.79,.941,1.18],
    [3.74,2.01,.896,1.124],[3.768,2.31,.815,1.052]
  ]
  function face(x,y,off=0){
    let i=1
    while(i<profile.length-1&&profile[i][0]<y)i++
    const [a,z]=profile[i-1],[h,d]=profile[i]
    return [x,y,z+(y-a)*(d-z)/(h-a)+x*x*.137-off]
  }
  function sheet(lo,hi,from,to,c,m=S.paint,buf=b){
    buf.loft(profile.slice(lo,hi+1).map(row=>{
      const a=from(row),w=to(row)-a
      return Array.from({length:11},(_,i)=>face(a+w*i/10,row[0]))
    }),c,m,false)
  }
  const left=q=>-q[2],right=q=>q[2]
  sheet(0,5,left,right,black,S.rubber)
  sheet(5,8,left,right,paint.mask)
  sheet(8,10,left,right,black)
  sheet(10,13,left,right,0x243b4c,S.window,glass)
  sheet(13,18,left,right,black)
  for(const d of [-1,1]){
    const inner=q=>d*q[2],outer=q=>d*q[3]
    sheet(0,2,inner,outer,0x1e252a,S.rubber)
    sheet(2,5,inner,outer,paint.skin)
    sheet(5,18,inner,outer,paint.mask)
    const edge=profile.map(([y,,,u])=>{
      const start=face(u,y)[2]
      const side=y<.65?1.32:y<3.41?1.377:y<3.57?1.373:y<3.68?1.369:y<3.74?1.291:1.103
      return Array.from({length:13},(_,i)=>{
        const t=i*Math.PI/24
        return [d*(u+(side-u)*Math.sin(t)),y,start+(3.11-start)*(1-Math.cos(t))]
      })
    })
    b.loft(edge.slice(0,3),0x212933,S.rubber,false)
    b.loft(edge.slice(2,16),paint.skin,S.paint,false)
    b.loft(edge.slice(15),paint.mask,S.paint,false)
    const crown=edge.at(-1),center=face(0,3.768)
    b.fan([center,...crown,[0,3.768,3.11]],black,S.paint)
    b.fan([...edge.map(row=>row.at(-1)),[0,3.766,3.11],[0,.255,3.11]],paint.skin,S.paint)
    b.loft(profile.slice(10,14).map(([y,,w])=>[face(d*w,y,.009),face(d*(w-.056),y,.009)]),black,S.rubber,false)
    const lens=(x,y,r,h,depth,c,m=S.paint)=>{
      const points=Array.from({length:18},(_,k)=>{
        const a=k*Math.PI/9
        return face(d*(x+Math.cos(a)*r),y+Math.sin(a)*h,depth)
      })
      b.fan(points,c,m)
    }
    const marker=tail?0xff3020:0xdfecff
    b.fan([[.59,1.116],[.609,1.42],[.659,1.555],[.784,1.609],[.865,1.61],[.742,1.16]]
      .map(([x,y])=>face(d*x,y,.021)),black,S.rubber)
    lens(.717,1.433,.113,.126,.035,0x737e83,S.steel)
    lens(.717,1.433,.097,.113,.042,0x080e11,S.rubber)
    lens(.717,1.433,.085,.097,.049,marker,S.light)
    lens(.717,1.445,.061,.061,.053,tail?0xff806d:0xffffff,S.bright)
    lens(.671,1.267,.034,.041,.043,0xe89c35,S.light)
    // Wipers, door handles and the edge of the maintenance flap.
    b.bar(face(d*.11,1.949,.046),face(d*.633,2.473,.048),.016,black,S.rubber,5)
    b.bar(face(d*.529,2.083,.059),face(d*.827,3.015,.071),.024,black,S.rubber,5)
    b.box(d*.218,.825,.388,.058,.175,.057,rim,S.steel)
    b.bar([d*.156,.921,.533],[d*.231,.677,.332],.022,rim,S.steel,5)
    const seam=edge[9].map(([x,y,z])=>[[x,y,z-.007],[x,y+.012,z-.008]])
    b.loft(seam.slice(0,6),0x36434c,S.rubber,false)
    b.bar([d*1.391,1.03,3.254],[d*1.391,2.818,3.254],.014,alloy,S.steel,5)
    b.bar([d*1.391,1.03,4.409],[d*1.391,2.818,4.409],.014,alloy,S.steel,5)
  }
  b.box(0,3.739,2.74,2.169,.058,.873,black,S.paint)
  b.box(0,3.592,1.621,.281,.111,.094,black,S.rubber)
  b.panel(0,3.592,1.568,.194,.069,.031,tail?rim:0xfffff3,tail?S.steel:S.light)
  labels.apply(parent,face)
  b.box(0,.813,.459,.311,.237,.761,0x37434d,S.steel)
  b.box(0,.899,.205,.425,.302,.287,0x4a5254,S.steel)
  b.box(0,1.063,.17,.48,.055,.347,0x707975,S.steel)
  b.bar([0,.873,.145],[0,.873,.003],.118,rim,S.steel,10)
  b.bar([0,.873,.016],[0,.873,-.009],.078,black,S.rubber,10)
  b.box(0,2.367,2.966,2.661,2.29,.19,0x24313d,S.cab)
  b.box(0,1.863,1.604,2.249,.43,1.213,0x35414a,S.cab)
  b.box(0,2.33,2.54,.59,.883,.151,black,S.cab)
  if(!tail){
    b.bar([0,2.007,2.318],[0,2.43,2.234],.178,0x345071,S.cab,7)
    b.sphere(0,2.407,2.231,.234,.084,.144,0x314765,S.cab,10)
    b.bar([0,2.425,2.193],[0,2.545,2.175],.058,0xae7d63,S.cab,7)
    b.loft([[2.469,2.125,.038,.045],[2.5,2.151,.072,.077],
      [2.551,2.168,.086,.099],[2.611,2.172,.092,.109],
      [2.666,2.18,.084,.095],[2.696,2.184,.058,.068]]
      .map(([y,z,w,h])=>Array.from({length:12},(_,i)=>
        [Math.sin(i*Math.PI/6)*w,y,z-Math.cos(i*Math.PI/6)*h])),0xc38f70,S.cab)
    b.sphere(0,2.673,2.177,.095,.064,.115,0x44332a,S.cab,9)
    b.sphere(0,2.565,2.067,.014,.028,.021,0xb58165,S.cab,6)
    b.bar([-.027,2.527,2.065],[.027,2.527,2.065],.004,0x713b33,S.cab,5)
    for(const d of [-1,1]){
      b.bar([d*.019,2.606,2.061],[d*.056,2.605,2.077],.005,0x3e3029,S.cab,5)
      b.sphere(d*.034,2.589,2.067,.015,.006,.007,0x28282a,S.cab,6)
      b.sphere(d*.085,2.581,2.155,.015,.029,.026,0xbc8969,S.cab,6)
      b.bar([d*.148,2.38,2.224],[d*.198,2.123,1.829],.066,0x3c5571,S.cab,5)
      b.bar([d*.203,2.123,1.829],[d*.311,2.089,1.668],.049,0xb98c73,S.cab,5)
    }
    b.box(0,2.133,1.324,1.015,.207,.198,0x16222d,S.cab)
  }
}

function bogie(b,z){
  b.box(0,.548,z,2.172,.442,2.663,0x1f282f,S.rubber)
  for(const d of [-1,1]){
    b.box(d*1.092,.47,z,.11,.14,2.4,rim,S.steel)
    for(const dir of [-1,1]){
      const x=d*.749,a=z+dir*.948
      b.bar([x-d*.059,.44,a],[x+d*.091,.44,a],.371,0x242a31,S.steel,12)
      b.bar([d*1.116,.44,a],[d*1.193,.44,a],.137,0x545e64,S.steel,7)
    }
  }
}

function roof(b,start,end,middle){
  const z=(start+end)/2,len=end-start
  b.box(0,3.592,z,2.274,.307,len,0x575e61,S.steel)
  b.box(0,3.781,z,1.921,.136,len-.71,0x434d52,S.steel)
  b.box(0,3.89,middle?z-3:z,1.786,.101,5.094,0x878f91,S.steel)
  for(const d of [-1,1]){
    const a=middle?z-3.1:z+1.197*d
    b.box(0,3.95,a,1.493,.03,1.488,0x263039,S.rubber)
    for(let i=-5;i<=5;i++)b.box(0,3.972,a+i*.12,1.424,.019,.027,0x737e80,S.steel)
    b.box(d*1.043,3.769,z,.058,.057,len-.295,0x292f33,S.steel)
  }
  if(!middle)return
  for(const d of [-1,1]){
    const x=d*.452,a=z+3.46
    b.bar([x,3.844,a],[x,4.021,a],.087,0x744132,S.steel,6)
    b.bar([x,4.015,a],[x*.74,4.368,a-1.727],.052,0x202929,S.steel,6)
    b.bar([x*.74,4.368,a-1.727],[x*.61,4.696,a+.25],.032,0x262e30,S.steel,6)
    b.bar([x*.74,4.368,a-1.727],[x,4.662,a-.209],.023,0x262e30,S.steel,5)
    b.box(0,4.734,a+d*.129,1.507,.039,.072,0x272d32,S.steel)
    b.bar([d*.714,4.732,a],[d*.952,4.595,a],.024,0x424648,S.steel,5)
  }
}

function body(b,glass,paint,len,middle){
  const from=middle?0:3.11,z=(from+len)/2,l=len-from
  const windows=!middle?[4.622,10.663,12.407,len-.428]:
    len>18?[.43,4.628,6.372,len-6.372,len-4.628,len-.43]:[.43,5.641,7.385,len-.43]
  b.box(0,.74,z,2.66,.362,l,black,S.rubber)
  b.box(0,.382,z,2.16,.213,l-1.87,0x25292b,S.steel)
  b.box(0,3.312,z,2.662,.326,l,0xdddfd9,S.cab)
  b.box(0,2.003,len-.087,2.65,3.198,.171,0x353c3e,S.rubber)
  if(middle)b.box(0,2.003,.087,2.65,3.198,.171,0x353c3e,S.rubber)
  for(const side of [-1,1]){
    const sidePanel=(at,y,w,h,r,c,m,off=0,buf=b)=>buf.panel(side*(1.381+off),y,at,w,h,r,c,m,true)
    const wall=(a,c,bottom,top,color,m=S.paint,w=1.376)=>{
      b.quad([side*w,bottom,a],[side*w,top,a],[side*w,top,c],[side*w,bottom,c],color,m)
    }
    wall(from,len,.294,.65,0x283038,S.rubber,1.32)
    wall(from,len,.65,1.654,paint.skin)
    wall(from,len,2.973,3.527,paint.skin)
    wall(from,windows[0],1.654,2.973,paint.skin)
    wall(windows.at(-1),len,1.654,2.973,paint.skin)
    if(paint===schemes.red)wall(from,len,.702,.799,paint.trim,S.paint,1.381)
    const curve=[[1.376,3.527],[1.367,3.608],[1.305,3.683],[1.212,3.741],[1.102,3.769]]
    b.loft([from,len].map(u=>curve.map(([w,y])=>[side*w,y,u])),paint.mask,S.paint,false)
    b.box(side*.683,3.134,z,.25,.034,l-.63,0xfff1d5,S.light)
    b.box(side*1.277,1.649,z,.18,.115,l,black,S.rubber)
    b.box(side*1.277,3.002,z,.179,.116,l,black,S.rubber)
    for(let k=0;k<windows.length;k+=2){
      const a=windows[k],c=windows[k+1],n=Math.round((c-a)/1.754),width=(c-a)/n
      wall(a,c,1.645,1.759,0x26323b,S.rubber,1.379)
      wall(a,c,2.887,2.98,0x26323b,S.rubber,1.379)
      for(let j=0;j<n;j++){
        const s=a+j*width,h=s+width/2
        wall(s,s+.117,1.739,2.918,0x273440,S.rubber)
        wall(s+width-.117,s+width,1.739,2.918,0x273440,S.rubber)
        b.box(side*1.285,2.304,s+.066,.148,1.141,.112,0xaab4b7,S.cab)
        glass.quad([side*1.366,1.741,s],[side*1.366,2.892,s],
          [side*1.366,2.892,s+width],[side*1.366,1.741,s+width],0x253845,S.glass)
        if(!(j%3))wall(s+.116,s+width-.116,2.571,2.618,rim,S.steel,1.383)
        for(const d of [-1,1]){
          b.box(side*.896,1.64,h+d*.452,.69,.923,.108,0x3f5367,S.cab)
          b.box(side*.896,2.087,h+d*.452,.588,.156,.118,0x677a86,S.cab)
        }
        if((j+side+k)%3===0){
          b.bar([side*1.012,1.68,h+.292],[side*1.012,1.924,h+.221],.153,j%2?0x775044:0x394857,S.cab,5)
          b.sphere(side*1.012,2.045,h+.199,.114,.133,.105,0xc59880,S.cab,6)
          b.sphere(side*1.012,2.126,h+.193,.118,.089,.115,0x463d33,S.cab,6)
        }
      }
    }
    for(let i=1;i<windows.length-1;i+=2){
      const door=(windows[i]+windows[i+1])/2
      sidePanel(door,1.917,1.77,2.341,.091,black,S.rubber)
      for(const d of [-1,1]){
        const u=door+d*.421
        sidePanel(u,1.913,.799,2.239,.054,paint.door,S.paint,.008)
        sidePanel(u,2.275,.613,1.139,.093,black,S.rubber,.016)
        sidePanel(u,2.275,.532,1.048,.077,0x213341,S.glass,.021)
        const x=side*1.404
        b.bar([x,1.51,u],[x+side*.014,1.51,u],.054,0x303935,S.steel,8)
        b.bar([x+side*.014,1.51,u],[x+side*.018,1.51,u],.035,0x78cd91,S.light,8)
      }
      b.box(side*1.336,.749,door,.126,.055,1.832,alloy,S.steel)
      b.box(side*1.384,3.104,door,.044,.036,1.745,0xeee9d9,S.light)
      // A compact second-class numeral beside the door.
      const x=side*1.387,q=door+1.072
      for(const [a,c,y,v] of [[-.079,.078,2.719,2.719],[.083,.083,2.711,2.605],
        [-.084,.082,2.591,2.591],[-.086,-.086,2.581,2.473],[-.079,.078,2.464,2.464]]){
        const u=q+a,w=q+c
        b.box(x,(y+v)/2,(u+w)/2,.012,Math.abs(y-v)+.032,Math.abs(u-w)+.031,0xffffff,S.body)
      }
    }
    if(!middle){
      sidePanel(3.83,1.962,.972,2.341,.097,rim,S.steel)
      sidePanel(3.83,1.962,.919,2.294,.088,paint.skin,S.paint,.009)
      sidePanel(3.83,2.253,.642,1.529,.103,black,S.rubber,.014)
      sidePanel(3.83,2.253,.562,1.436,.099,0x244056,S.glass,.021)
      b.box(side*1.412,1.381,3.997,.035,.038,.201,alloy,S.steel)
    }
  }
  roof(b,from,len,middle)
  if(!middle){
    bogie(b,3.69);bogie(b,len+pitch/2)
    b.box(0,2.046,len+.235,2.423,3.049,.621,0x161b1f,S.rubber)
    for(let k=1;k<=5;k++)b.box(0,2.041,len+k*.084,2.488,3.109,.038,0x393e41,S.rubber)
  }
}

export function regionalUnit(mat,type,index,sections=lengths){
  const paint=schemes[type],group=new Group()
  const length=sections.reduce((sum,len)=>sum+len)+2*pitch
  const labels=graphics(type,index,length)
  const cars=sections.map((len,i)=>{
    const car=new Group(),shell=new Group(),b=new Batch(),glass=new Batch()
    if(i===2){shell.position.z=len;shell.rotation.y=Math.PI}
    car.add(shell);group.add(car)
    if(i!==1)nose(b,glass,shell,paint,i===2,labels)
    body(b,glass,paint,len,i===1)
    b.mesh(mat.main,shell);glass.mesh(mat.glazing,shell)
    return car
  })
  const place=trainFollower(cars,sections,pitch)
  return {group,cars,length,setDestination:labels.update,move:(path,s,doors=0,x=0,reverse=false)=>place(path,s,x,reverse)}
}

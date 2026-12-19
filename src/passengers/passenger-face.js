import { S,mix,tint } from '../rendering/geometry.js'
import { surface,sweep,tau } from './passenger-surface.js'

// Facial landmarks in millimetres above the chin, front, back, half-width,
// nasal bridge and alae. The small extra sections at the eyelids and mouth
// are used only for the people sitting immediately next to the ride camera.
const contours=[
  [7,79,-71,9],[10,92,-52,25],[15,100,-33,34],[22,104,-4,45],
  [30,104,26,52],[38,105,46,57],[45,109,57,61],[51,110,66,64],
  [57,109,73,66],[64,108,78,68,1],[69,107,82,69,6,3],
  [73,107,85,70,17,8],[77,107,88,71,22,10],[82,108,91,72,23,7],
  [88,109,93,73,19,3],[95,109,95,74,15],[103,108,97,74,13],
  [110,106,99,74,11],[116,105,100,74,10],[122,107,102,74,7],
  [129,111,103,75,3],[136,112,104,76,1],[146,111,105,77],
  [161,108,104,78],[176,104,100,78],[193,95,91,74],
  [211,81,77,64],[222,64,58,51],[231,41,38,33],[236,7,9,7]
]
// End the low-detail scalp inside the hair rather than tessellating
// the hidden crown. Keep the nose, lips and eyelids at full height.
const trimmedScalp=contours.slice(0,26)
const compact=contours.filter((_,i)=>i<=25&&![1,3,5,7,9,11,14,17,21,24].includes(i))
const sides=[-1,1]
const sq=x=>x*x
const fall=(x,w)=>Math.exp(-sq(x/w))
const darkHair=tint(0x231815,1)
const iris=[0x3e3022,0x513428,0x493729,0x35504f,0x566451,0x372c29]
const blueBlack=0x1e1b21

function portrait(b,k,female,skin,hair,phone,near,lids){
  const beard=!female&&(k%3===1||k%7===6)
  const width=(female?.989:1.054)+.044*Math.sin(2.42*k)
  const nose=(female?.898:.981)+.081*Math.cos(1.38*k)
  const smile=(phone?.82:2.46)+2.22*Math.cos(k*2.7+.3)
  const beside=30.5+1.6*Math.cos(1.7*k)
  const cheeks=1.078+.145*Math.sin(k)
  const pink=mix(skin,tint(0xbe534c,1),.41)
  const lower=mix(skin,tint(female?0xac4654:0xa95852,1),female?.63:.36)
  const brows=mix(tint(hair,.87),darkHair,.34)
  const rows=near?(lids?trimmedScalp:contours):compact
  const forward=near?[0,3.8,7.6,11.4,15.2,19.5,24,29,34,39,44,49,55,61,68,76,85]:
    [0,12,23,34,46,61,77]
  const angles=forward.map(d=>Math.asin(d/90))
  for(let i=1,n=near?(lids?7:13):4,a=angles.at(-1);i<n;i++)angles.push(a+(Math.PI-a)*i/n)
  angles.push(Math.PI)
  const full=[...angles.slice(1,-1).reverse().map(v=>-v),...angles]
  const profiles=[]
  function sample(row,a){
    const [y,front,back,w,bridge=0,wing=0]=row
    const radius=w*width,z=radius*Math.sin(a),s=Math.abs(z)
    const f=Math.cos(a)
    let x=(back-front)*.5-f*(back+front)*.5
    let tintAt=skin
    if(f>0){
      const orbit=fall(s-beside,15)*fall(y-115,10)
      const cheek=fall(s-41,22)*fall(y-89,23)
      const muzzle=fall(z,23)*fall(y-50,18)
      const ala=fall(s-11,6)
      const widthN=nose*(7.04+4.92*fall(y-78,12))
      x+=orbit*3.47-cheek*6.32*cheeks-muzzle*2.45
      x-=nose*(bridge*fall(s,widthN)+wing*ala)
      x+=.81*fall(s-21,4)*fall(y-59,13)
      const shadow=.205*orbit+.218*fall(s,19)*fall(y-69,5.9)+.127*fall(s,20)*fall(y-35,5.8)
      tintAt=tint(mix(skin,pink,.54*cheek),1.049+.061*cheek-shadow+.029*fall(y-142,18))
      if(beard){
        const edge=37+Math.min(67,1.18*Math.max(0,s-26))
        const beardWeight=Math.max(0,Math.min(1,(edge-y)*.098))+.41*fall(y-59,6)*fall(s,20)
        tintAt=mix(tintAt,hair,Math.min(.88,.77*beardWeight))
      }
    }
    const shade=(.73+.27*Math.min(1,y/27))*(.84+.16*Math.max(0,f))
    const scalp=1-.19*Math.max(0,Math.min(1,(y-155)/40))
    return [x*scalp*.001,1.5+y*.001,z*scalp*.001,tint(tintAt,shade)]
  }
  for(const row of rows)profiles.push(angles.map(a=>sample(row,a)))
  surface(b,rows.length,full.length,(j,i)=>i<angles.length-2?sample(rows[j],full[i]):profiles[j][i-angles.length+2])
  // Sample the actual skin triangles under the eyelids and lips. This keeps
  // both features attached on narrow and wide faces, including low detail.
  const at=(y,z,depth,colour)=>{
    const p=Math.abs(z)*.001
    const j=Math.max(1,rows.findIndex(([h])=>h>=y))
    const sample=i=>{
      const row=profiles[i]
      let n=1
      while(n<row.length-1&&row[n][2]<p)n++
      const a=row[n-1],c=row[n]
      return a[0]+(c[0]-a[0])*Math.min(1,(p-a[2])/Math.max(1e-6,c[2]-a[2]))
    }
    const t=(y-rows[j-1][0])/(rows[j][0]-rows[j-1][0])
    return [sample(j-1)*(1-t)+sample(j)*t-depth*.001,1.5+y*.001,z*.001,colour]
  }

  for(const sign of sides){
    const eye=beside+sign*.39,ey=114.4+.49*sign*Math.sin(k)
    const open=phone?3.14:(lids?5.12:4.41)+.55*Math.sin(k)
    const lid=tint(skin,.82)
    const white=mix(tint(0xefe9e2,1),skin,lids?.28:.39)
    const brown=tint(iris[k%iris.length],1)
    const gaze=lids?0:phone?-2.2:1.37*Math.sin(k+2)*sign
    const irisCenter=lids?.43:phone?-2.33:.41
    const cols=near?19:9,levels=near?8:4
    surface(b,levels,cols,(j,i)=>{
      const u=i/(cols-1)*2-1,shape=Math.max(.04,1-u*u)
      const t=j/(levels-1)
      const a=u*14-gaze,h=((open+2.9)*t-2.9)*shape
      const r=Math.hypot(a,h-irisCenter)
      const shade=.97-.27*sq(t)-.217*Math.abs(u)
      let colour=r<3.44?[.061,.053,.054]:r<6.11?tint(brown,(r>4.9?.55:1)*(.73+.39*(1-t))):white
      if(near&&r<4&&Math.abs(a+sign*1.7)<1&&Math.abs(h-1.11)<.65)colour=[.91,.934,.99]
      // A rotating portrait can request blink targets at the lower lid.
      // Retract the iris behind the lashes while keeping the corners fixed.
      if(lids)lids.push({i:b.p.length,dy:-(h+2.16*shape)*.001,dz:.003*shape})
      return at(ey+h+.98*u,sign*(eye+14*u),1.41+2.55*shape*(.88+.12*Math.sin(Math.PI*t)),tint(colour,shade))
    },false)
    if(!near){
      const h=ey+irisCenter+.86,z=sign*(eye+gaze)+1.54
      const pt=(dy,dz)=>at(h+dy,z+dz,4.6,skin).slice(0,3)
      b.quad(pt(-.77,0),pt(0,-.8),pt(.89,0),pt(0,.84),0xc4bcaa)
    }
    for(const dir of sides){
      const upper=dir===1,n=near?5:3
      surface(b,n,near?13:6,(j,i)=>{
        const u=i/(near?12:5)*2-1,t=j/(n-1),shape=1-u*u
        const base=(upper?open:-2.9)*shape
        const edge=(upper?6.33:4.3)*dir*(.3+.7*shape)
        const colour=upper&&j===0?tint(brows,.62):j===n-1?skin:j===1&&near?lid:tint(skin,upper?.9:1.014)
        const height=base+t*edge+.98*u
        const above=(1-t)*(1.77+2.95*shape)+.91*Math.sin(t*Math.PI)+.24
        if(lids)lids.push({i:b.p.length,dy:-(base+2.16*shape)*(1-t)*.001,dz:-.00056*(1-t)*shape})
        return at(ey+height,sign*(eye+14.43*u),above,colour)
      },false)
    }
    surface(b,3,near?10:7,(j,i)=>{
      const t=i/(near?9:6),u=t*2-1
      const h=ey+13.8+6.12*Math.sin(t*2.86)-2.9*t*t+sign*.71
      const weight=(female?2.68:3.53)*(.17+.85*(1-t*t))*(lids?.66+.34*Math.min(1,t*5):1)
      return at(h+(j-1)*weight,sign*(eye-17+39*t),j===1?1.49:.89,j===1?brows:tint(brows,1.18))
    },false)
    // Warm occlusion at the base of the nostril.
    surface(b,2,near?6:4,(j,i)=>{
      const t=i/(near?5:3)
      return at(71.1-1.34*t+(j*2-1)*Math.sin(t*Math.PI)*1.23,sign*nose*(4.45+7*t),1.16,tint(skin,.41))
    },false)
    const ear=sign*width
    if(lids){
      // Fold the outer rim back over a recessed concha.
      const rim=[[1,.066,.69],[.991,.081,.91],[.925,.087,.99],[.778,.088,.94],
        [.68,.084,.71],[.535,.084,.76],[.41,.087,.85],[.298,.085,.69],[0,.084,.59]]
      surface(b,rim.length,16,(j,i,a)=>{
        const [u,w,q]=rim[j],s=Math.sin(a),c=Math.cos(a)
        const x=-.015+.0169*s*u*(1+.19*c)+.005*c*u
        const tip=.0025*c*u-.0064*sq(c*u)
        return [x,1.596+.031*c*u,ear*(w+tip+.0036*s*u),tint(skin,q+.081*s*u)]
      })
    }else surface(b,near?6:4,near?12:8,(j,i,a)=>{
      const t=j/(near?5:3),r=Math.sin(Math.PI*1.15*t)
      const height=1.596+.031*Math.cos(a)*(1-.9*t)
      return [-.007+.0153*Math.sin(a)*(1-.87*t)+.0043*Math.cos(a),height,
        ear*(.069+.016*r+.006*t),tint(skin,.81+.127*Math.sin(a)-.27*t*t)]
    })
    if(female&&k%3!==2)b.sphere(-.009,1.57,.079*ear,.0039,.004,.0046,0xe3bd83,S.steel,5)
    if(k%4===2||k%7===3){
      const rim=[]
      const n=near?24:12
      for(let j=0;j<=n;j++){
        const a=tau*j/n,r=Math.cos(a),h=Math.sin(a)
        rim.push([-.125+.005*r,1.614+.0179*h*(1+.11*h),sign*(.033+.0256*r),.00164])
      }
      sweep(b,rim,blueBlack,near?5:4,[1,0,0],S.rubber)
      sweep(b,[[-.12,1.62,sign*.057,.0023],[-.103,1.621,sign*.069,.0024],
        [-.015,1.62,sign*.083,.0021],[.006,1.609,sign*.08,.00196]],blueBlack,4,[0,1,0],S.rubber)
    }
  }
  if(k%4===2||k%7===3)sweep(b,[[-.129,1.618,-.009,.002],[-.13,1.62,0,.00185],
    [-.129,1.618,.009,.002]],blueBlack,4,[1,0,0],S.rubber)
  surface(b,near?7:5,near?17:11,(j,i)=>{
    const u=i/(near?8:5)-1,base=1-u*u,a=Math.abs(u),t=2*j/(near?6:4)-1
    const h=t>0?4.05+1.46*fall(a-.26,.22)-.56*fall(a,.18):5.72
    const middle=48.2+smile*u*u-.67*fall(a-.42,.21)
    const shade=t===0?.578:t>0?.865:1.067
    const colour=tint(mix(lower,skin,.49*Math.pow(Math.abs(t),3)),shade)
    return at(middle+t*h*base,u*(female?22.65:24.11),.56+2.88*(1-t*t*.88)*base,colour)
  },false)
  return width
}

function hairstyle(b,k,female,width,hair,accent,near,trimmed){
  const cap=k%6===5,bun=female&&k%3===1
  const cropped=!female&&k%4===0
  const waves=female&&!bun&&!cap
  const part=k%2?.42:-.4
  const depth=near?(trimmed?12:14):7,count=near?(trimmed?44:56):20
  const crown=cap?1.736:(cropped?1.737:female?1.756:1.748)+.007*Math.sin(k)
  const colour=cap?tint(hair,.87):hair
  // Follow the temples down to each ear and taper across the nape.
  const strand=(t,a)=>{
    const tip=t**.88
    const u=a+part*Math.sin(Math.PI*t)*.483
    const f=Math.cos(a)
    const temple=fall(Math.abs(a)-1.21,.19)
    const fringe=fall(a+part,.63)*(trimmed?.005:female?.006:cropped?.002:.014+.012*Math.sin(2*k))
    const templeRise=trimmed?.014*fall(Math.abs(a)-.56,.64):cropped?.021*fall(Math.abs(a)-.86,.42):k===3?.024*fall(a,.81):0
    const root=1.591+.078*f-.011*temple+.007*Math.sin(a*3+part)+.007*fall(a-part,.126)-fringe+templeRise
    const y=root+(crown-root)*Math.sin(tip*Math.PI/2)
    const volume=Math.sqrt(Math.max(0,1-sq((y-1.623)/(crown-1.623))))
    const locks=.0023*Math.sin(13*a+5*t+k)+.0017*Math.cos(6*a-2*t)
    const ridge=.012*Math.sin(Math.PI*t)*(1+Math.cos(8*a+2*t))
    const fold=.994-.105*Math.max(0,1-t*7)
    const bulk=fold*volume*((cropped?1.005:1.042)+.01*Math.sin(37*a)+locks+ridge)
    const x=-.003-.12*bulk*Math.cos(u)+tip*.013
    const z=width*.089*bulk*Math.sin(u)+part*.027*t
    const shade=.84+.199*Math.sin(Math.PI*t)+.116*Math.cos(9*a+.54*k)+.123*Math.cos(27*a+t+1)
      +.098*Math.cos(17*a+2*t)+.058*Math.cos(31*a-3*t)
    return [x,y+.002*Math.cos(7*a)*Math.sin(Math.PI*t),z,tint(colour,shade*(1+.124*Math.sin(5*u)))]
  }
  surface(b,depth,count,(j,i,angle)=>strand(j/(depth-1),angle-Math.PI))
  if(near&&!cap){
    // Curved flyaway ridges and highlights follow the direction of growth.
    const n=trimmed?24:38
    for(let i=0;i<n;i++){
      const a=i/n*tau-Math.PI,alt=i%4
      surface(b,10,3,(j,v)=>{
        const t=.037+j*.101
        const [x,y,z,c]=strand(t,a+(v-1)*(.012+.008*Math.sin(t*Math.PI)))
        const d=(v===1?.0019:.00024)*(1-.27*t)
        const shade=alt===0?1.42:alt===1?.68:alt===2?1.25:.96
        return [x-d*Math.cos(a),y+d*t,z+d*Math.sin(a),tint(c,shade)]
      },false)
    }
  }
  if(bun){
    surface(b,near?11:6,near?27:11,(j,i,a)=>{
      const t=j/(near?10:5),h=(t-.5)*Math.PI
      const curl=.86+.102*Math.cos(a*7-t*9)+.041*Math.sin(a*11+t*4)
      const r=Math.cos(h)*curl
      return [.108+.074*r*Math.cos(a),1.708+.069*Math.sin(h),
        .065*r*Math.sin(a),tint(hair,.74+.23*curl+.15*Math.sin(11*a-4*t))]
    })
  }
  if(waves){
    const len=k===2?.315:k%3===0?.261:.201
    surface(b,near?12:6,near?39:16,(j,i)=>{
      const t=j/(near?11:5),a=1.26+(Math.PI-1.26)*2*i/(near?38:15)
      const g=.008*Math.cos(a*16+t*3)+.008*Math.sin(a*4-7*t)
      const h=1.682-t*(len+.018*Math.sin(a*9))
      const taper=Math.min(1,.75+t*1.6)
      return [.008+t*.019-(.104+g)*Math.cos(a)*taper,
        h,(.09+.029*t+g)*Math.sin(a)*taper,tint(hair,.834+.177*Math.cos(a*11+t*4))]
    },false)
    for(const side of sides){
      const path=[]
      for(let j=0;j<=7;j++){
        const t=j/7
        const r=.002+.026*Math.sin(Math.PI*Math.pow(t,.63))
        path.push([-.042+.09*t+.011*Math.sin(t*7),1.696-len*t,
          side*(.062+.041*t+.006*Math.cos(t*7)),r,r*1.12])
      }
      sweep(b,path,tint(hair,.89),near?9:5)
    }
  }else if(!cap){
    for(const d of sides){
      const path=[[-.055,1.66,d*.074*width,.008],[-.046,1.642,d*.075*width,.0093],
        [-.035,1.613,d*.072*width,.0065],[-.028,1.591,d*.072*width,.0016]]
      sweep(b,path,tint(hair,.82),near?7:4)
    }
  }
  if(cap){
    const shapes=[[1.639,.121,.099],[1.648,.128,.103],[1.678,.126,.101],
      [1.681,.121,.095],[1.717,.108,.085],[1.759,.073,.065],[1.778,.017,.024]]
    surface(b,shapes.length,near?44:16,(j,i,a)=>{
      const [y,x,z]=shapes[j]
      return [.005+j*.002+Math.cos(a)*x,y+Math.cos(a)*-.007,Math.sin(a)*z,
        tint(accent,(j<3?.827:1)*(i%2?.938:1))]
    })
  }
}

// Only the driver's separately animated portrait supplies a lid buffer.
// Its neutral orientation leaves the gaze to the cab update, and the shorter
// hair covers the scalp above the last retained forehead row.
export function passengerFace(b,k,female,complexion,hairColour,accent,phone,near,lids=null){
  const start=b.p.length
  const skin=tint(complexion,1),hair=tint(hairColour,1)
  const width=portrait(b,k,female,skin,hair,phone,near,lids)
  hairstyle(b,k,female,width,hair,accent,near,!!lids)
  // Rotate about the base of the neck. Keep the chin clear of the collar.
  const pitch=lids?0:phone?.299+.041*Math.sin(k*2):.035+(k%3-1)*.047
  const turn=lids?0:phone?-.071*Math.sin(k):Math.sin(k*1.72+.57)*.37
  const c=Math.cos(pitch),s=Math.sin(pitch),ct=Math.cos(turn),st=Math.sin(turn)
  for(let i=start;i<b.p.length;i+=3){
    const x=b.p[i],y=b.p[i+1]-1.51,z=b.p[i+2]
    const tx=x*c-y*s
    b.p[i]=tx*ct-z*st-.026
    b.p[i+1]=1.511+x*s+y*c
    b.p[i+2]=tx*st+z*ct
  }
}

import {tint, mix} from '../rendering/geometry.js'
import {surface,sweep} from './passenger-surface.js'

// Standing rows are [height, centre, half-depth, half-width, shade, slant].
// Wrinkles fade along the raised seams. Most of the falloff at the inside
// of the thigh is baked here so that it survives in the low-cost crowd LOD.
function jeans(b,rows,side,colour,near,k){
  surface(b,rows.length,near?14:8,(j,i,a)=>{
    const [y,x,z,d,w,q=1,slope=0]=rows[j]
    const u=Math.cos(a),v=Math.sin(a)
    const crease=Math.sin(3*a+1.3*j+k)*.026
    const inside=Math.max(0,-v*side)
    const shade=q*(1-.23*inside**3+.044*Math.cos(4*a+j)+crease)
    return [x+u*d*(1+crease),y+slope*u,z+v*w,tint(colour,shade)]
  })
}

// Heel, instep, toe box, rim and laces are profiled separately. Rotate
// around the ankle, keeping the longest edge of the sole on the pavement.
function footwear(b,k,x,y,z,angle,shoes,sole,near){
  const c=Math.cos(angle),s=Math.sin(angle)
  const boot=k===1||k===4||k===6||k===10
  const lace=mix(tint(shoes,1),tint(sole,1),.83)
  const local=(u,h,v)=>[x+c*u+s*v,y+h,z+c*v-s*u]
  const last=[
    [.069,.031,.111],[.039,.054,.137],[-.008,.057,.137],[-.068,.052,.118],
    [-.124,.061,.079],[-.177,.059,.068],[-.2,.042,.054],[-.209,.017,.041]
  ]
  // A rounded last with a small toe spring. The tongue recedes more
  // quickly at the outside edges than at the laces.
  const dark=tint(sole,.58),light=tint(sole,1)
  surface(b,last.length,near?12:10,(j,i)=>{
    const [u,w,h]=last[j]
    const side=i<(near?6:5)?1:-1,step=side>0?i:(near?11:9)-i
    const n=near||!step?step:step+1
    const lift=j===7?.012:j===6?.006:0
    const v=w*[.94,1,1,.96,.78,.28][n]*side
    const height=[.003+lift,.01+lift,.028+.61*lift,.036+.6*lift,h*.54+.021,h][n]
    const col=n===0?dark:n<3?light:tint(shoes,[0,0,0,.79,1,1.08][n])
    return [...local(u,height,v),col]
  })
  // Close the heel and tip and add a small reinforcing patch at the back.
  for(const j of [0,7]){
    const [u,w,h]=last[j],v=j?.015:.003
    b.quad(local(u,v,-w*.94),local(u,v,w*.94),local(u,.029,w),local(u,.029,-w),light)
    b.fan([local(u,.029,-w),local(u,.029,w),local(u,.035,w),
      local(u,h,w*.28),local(u,h,-w*.28),local(u,.035,-w)],shoes)
  }
  if(boot){
    surface(b,4,8,(j,i,a)=>{
      const h=[.062,.129,.174,.18][j]
      const r=[.074,.076,.067,.059][j]
      return [...local(r*Math.cos(a)-.003,h,r*.91*Math.sin(a)),tint(shoes,j===3?.67:1.04)]
    })
  }else{
    for(const dir of [-1,1]){
      const outer=(j,top)=>{
        const [u,w,h]=last[j]
        return local(u,.034+top*(h-.039),dir*(w+.0012)*(1-top*.34))
      }
      b.quad(outer(1,.36),outer(2,.52),outer(4,.22),outer(3,.19),tint(shoes,1.44))
    }
    const n=near?5:3
    for(let i=0;i<n;i++){
      const t=i/(n-1),u=-.128+.056*t,h=.079+.038*t
      const pos=(d,v)=>local(u+d,h+d*.68+.002-.005*Math.abs(v),v*.026)
      surface(b,2,3,(j,l)=>[...pos(j?.003:-.003,l-1),lace],false)
    }
  }
}

export function legs(b,opt,end){
  const {w,k,seated,walking,longCoat,pants,shoes,sole,near,base}=opt
  const feet=[]
  for(const side of [-1,1]){
    const hip=side*.095*w
    const stagger=.5+.5*Math.sin(1.37*k+.7)
    const angle=side*(walking?.046:.086+.174*stagger)
    let ankle,z
    if(seated){
      const knee=side*(.096*w+.018+.049*(1-stagger))
      z=knee+side*(.019+.026*Math.cos(k*2))
      ankle=-.458+side*(.074*stagger-.046)+.034*Math.sin(k*1.52)
      // One continuous sleeve of fabric rounds the knee. Its underside
      // rests on the seat plane at .822, independently of seat height.
      const bend=ankle+.445,delta=z-knee
      const path=[
        [.096,.909,hip,.048,.052,.61],[.021,.914,hip,.092,.093,.72],
        [-.099,.915,hip,.094,.093,.92],[-.252,.904,knee*.92,.082,.082],
        [-.344,.897,knee,.077,.075],[-.393,.89,knee,.074,.072,.95],
        [-.425,.875,knee,.073,.073],[-.444,.85,knee,.073,.072],
        [-.448,.812,knee,.071,.069,.94],[-.44+.21*bend,.776,knee+.22*delta,.069,.07,.87],
        [-.435+.42*bend,.705,knee+.45*delta,.067,.067],[-.44+.68*bend,.629,knee+.7*delta,.06,.062],
        [ankle-.13*bend,base+.231,knee+.88*delta,.053,.054,.95],
        [ankle,base+.194,z,.052,.054,.92],[ankle-.007,base+.154,z,.055,.061,.85],
        [ankle+.002,base+.134,z,.059,.057,.95],[ankle,base+.101,z,.055,.061,.78]
      ]
      // Lower vehicle cushions leave less distance between knee and ankle.
      for(let j=9;j<=11;j++)path[j][1]+=(base-.332)*(j-8)*.16
      sweep(b,path,pants,near?14:10)
      end('lap',side)
    }else{
      const stance=walking?0:.026+stagger*.028
      z=hip+stance*side
      ankle=walking?0:Math.sin(k*2+1.1)*.067*side
      const knee=walking?-.036:ankle*.47-.013
      const q=hip+side*stance*.59
      const thigh=[[.508,knee,q,.07,.072,1,.007],[.558,knee+.006,q,.074,.073,.95,-.006],
        [.619,knee+.006,q,.074,.076,1,.005]]
      if(longCoat)thigh.push([.694,.002,hip,.068,.067,.75],[.746,.004,hip,.068,.067,.52])
      else thigh.push([.719,.004,hip,.086,.084,.98],[.818,.008,hip,.092,.086,.83],
        [.891,.009,hip*.9,.086,.08*w,.73],[.946,.01,hip*.84,.074,.069*w,.54])
      const shin=[
        [.085,ankle,z,.055,.056,.61],[.108,ankle-.008,z,.06,.062,.76,-.003],
        [.125,ankle-.003,z,.061,.062,.99,-.007],[.144,ankle+.004,z,.056,.052,.83,.008],
        [.168,ankle-.007,z,.051,.056,.97,-.007],[.207,ankle,z,.049,.051,.94],
        [.309,ankle*.66+knee*.34+.012,z*.61+q*.39,.062,.064],
        [.37,knee*.63+ankle*.37+.023,q,.068,.067,.98],[.433,knee+.009,q,.066,.066,.89,-.007],
        [.459,knee-.002,q,.069,.068,.96,.008],[.481,knee,q,.07,.071]
      ]
      if(walking){
        // The plaza walkers use a two-bone solution about these centres.
        // Overlap the two rounded ends throughout the swing of the knee.
        jeans(b,[[.419,knee,q,.021,.022,.78],[.446,knee,q,.06,.061,.88],
          [.478,knee,q,.072,.073],...thigh],side,pants,near,k)
        end('thigh',side)
        jeans(b,[...shin,[.508,knee,q,.059,.06],[.531,knee,q,.022,.022]],side,pants,near,k)
        end('shin',side)
      }else{
        jeans(b,[...shin,...thigh],side,pants,near,k)
        end('leg',side)
      }
    }
    footwear(b,k,ankle,base,z,angle,shoes,sole,near)
    feet.push({x:ankle-.062*Math.cos(angle),z:z+.062*Math.sin(angle),angle})
    end('shoe',side)
  }
  return feet
}

// Solve both legs together. A planted foot moves backwards in model space
// at the walking speed. Its height follows the platform or the carriage
// floor, including the instant when only the front foot has crossed the gap.
const thigh=Math.hypot(.431,.036),calf=Math.hypot(.379,.036)
const upperTilt=Math.atan2(.036,.431),lowerTilt=Math.atan2(.036,.379)
const crossing=x=>{
  const t=Math.max(0,Math.min(1,.5-x/.176))
  return t*t*(3-2*t)
}
export function boardingSteps(person,pace,stride,yaw,distance,stepHeight,progress){
  const {scale}=person
  const legs=person.steps??=[{},{}]
  const reach=.284*stride
  let hips=.81
  for(let i=0;i<2;i++){
    const leg=legs[i]
    const phase=(pace/Math.PI+1-i)%2,air=phase>1,t=air?phase-1:phase
    const x=reach*(air?Math.cos(Math.PI*t):2*t-1)
    const fore=distance+scale*(Math.cos(yaw)*x+Math.sin(yaw)*(i-.5)*.19)
    const rise=(crossing(fore)-progress)*stepHeight/scale
    const lift=air?stride*(.086+.12*Math.abs(stepHeight))*Math.sin(Math.PI*t)**2:0
    leg.x=x;leg.rise=rise;leg.height=rise+lift
    // Keep the standing leg just short of full extension. This also
    // prevents either knee from reversing on a high step into an ET.
    hips=Math.min(hips,Math.sqrt(.81*.81-x*x)+leg.height)
  }
  for(const leg of legs){
    const x=leg.x,down=hips-leg.height
    const bend=Math.acos(Math.max(-1,Math.min(1,(x*x+down*down-thigh*thigh-calf*calf)/(2*thigh*calf))))
    leg.hip=Math.atan2(x,down)-Math.atan2(calf*Math.sin(bend),thigh+calf*Math.cos(bend))+upperTilt
    leg.knee=bend-upperTilt-lowerTilt
  }
}

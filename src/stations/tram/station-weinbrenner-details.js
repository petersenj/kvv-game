import { S } from '../../rendering/geometry.js'
import { originFrame } from './station-street-links.js'
import { stationBikes } from './station-street-details.js'

// The two short emergency stops on the northern arm of Schillerstraße
// share the road. No kerb here and no passenger exchange on through trips.
// The alignment of 6 comes from the OSM platform line, 5 from the KVV plan.
export function weinbrennerStops(batch,base){
  const b=batch.rigid(),local=originFrame(base,batch.frame)
  const q=(u,v,h)=>local(-1484.32+.4372*v+.8993*u,h,-319.5-.8993*v+.4372*u)
  const dark=0x293740,white=0xe5e4d8
  for(const d of [-1,1]){
    const p=(u,v,y)=>q(d*u,v,y)
    const deck=(u,v,a,c,y,color)=>b.quad(p(u,a,y),p(v,a,y),p(v,c,y),p(u,c,y),color,S.asphalt)
    const a=-15.3,c=19.9
    deck(3.43,4.41,a,c,.056,0x67696a)
    deck(3.46,3.57,a,c,.065,white)
    for(const v of [a,c])deck(3.56,4.37,v,v+.101,.065,white)
    for(let i=0;i<11;i++)deck(3.93,4.04,a+i*3.2,a+i*3.2+1.57,.065,0xe7be57)
    const v=d>0?c-.42:a+.42
    const front=(u,y,t)=>p(4.92+u,v+t,y)
    const plate=(x,y,w,h,t,color)=>{
      b.quad(front(x-w,y-h,t),front(x+w,y-h,t),front(x+w,y+h,t),front(x-w,y+h,t),color,S.paint)
    }
    b.bar(front(0,-.183,0),front(0,2.994,0),.046,0xac1c32,S.steel,8)
    b.bar(front(0,-.164,0),front(0,.196,0),.126,dark,S.rubber,8)
    for(const side of [-1,1]){
      const t=side*.056
      plate(0,2.773,.24,.397,t,dark)
      plate(0,2.927,.228,.222,t*1.022,white)
      for(const x of [-.08,.08])plate(x,2.929,.022,.121,t*1.045,0x238251)
      plate(0,2.929,.08,.019,t*1.045,0x238251)
      // Number plates 5 and 6 have just one segment different.
      const k=side*d
      for(const y of [2.431,2.528,2.625])plate(0,y,.067,.014,t*1.045,white)
      plate(k*.055,2.576,.013,.046,t*1.045,white)
      plate(-k*.055,2.48,.013,.046,t*1.045,white)
      if(d>0)plate(k*.055,2.48,.013,.046,t*1.045,white)
    }
  }
  stationBikes(b,local,-1508.53,-226.23,7,.058)
}

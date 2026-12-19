import {S} from '../../rendering/geometry.js'
import {plazaSections,plazaKerb,plazaRaised,plazaHalfPlate,plazaRamp} from './plaza-platforms.js'

// Draw each slice with the exact same edge for the wearing surface, kerb
// and raised strips. Thin tips of the surveyed islands taper to a point.
export function plazaPlatform(b,metal,ref){
  const rows=plazaSections(ref),center=plazaRaised[ref],dir=ref<23?1:-1
  const onPlate=u=>center&&Math.abs(u-center)<plazaHalfPlate+plazaRamp
  const lerp=(a,c,t)=>a.map((v,i)=>v+(c[i]-v)*t)
  const top=(q,d=0,h=0)=>[q[0],q[3]+h,q[1]+dir*Math.min(Math.abs(q[1]-q[2]),d)]
  const rear=(q,d=0,h=0)=>[q[0],q[3]+h,q[2]-dir*d]
  const wall=(a,c,colour)=>b.quad(a,c,[c[0],.05,c[2]],[a[0],.05,a[2]],colour,S.concrete)
  function slice(a,c){
    const u=(a[0]+c[0])/2,raised=onPlate(u)
    const span=Math.min(Math.abs(a[1]-a[2]),Math.abs(c[1]-c[2]))
    b.quad(top(a),top(c),rear(c),rear(a),raised?0xbab8ae:0xa2a09b,raised?S.concrete:S.pavers)
    wall(top(a),top(c),raised?0xb9b8af:0x958f83)
    wall(rear(c),rear(a),0x837f77)
    if(span<.74||Math.abs(c[1]-a[1])>c[0]-a[0])return
    const strip=(lo,hi,h,col,m=S.concrete)=>b.quad(top(a,lo,h),top(c,lo,h),top(c,hi,h),top(a,hi,h),col,m)
    strip(0,.19,.003,0xd4d3c9)
    strip(.19,.32,.004,0x43484a)
    strip(.32,.61,.006,0xd4d0c0)
    // Longitudinal guide bars follow the curved island. The standard
    // tactile shader runs across these east-west platforms.
    for(let i=0;i<6;i++)strip(.33+i*.047,.354+i*.047,.008,0xf4f0de)
    strip(.61,.72,.005,0x47474a)
    if(!raised)return
    b.quad(rear(a,.12,.004),rear(c,.12,.004),rear(c,0,.004),rear(a,0,.004),0x8e908b,S.concrete)
    // Shallow seams divide the pale prefabricated platform plates.
    const end=lerp(a,c,Math.min(1,.012/(c[0]-a[0])))
    b.quad(top(a,.72,.003),top(end,.72,.003),rear(end,.12,.003),rear(a,.12,.003),0x696963,S.concrete)
    b.quad(top(a,-.001,.001),top(end,-.001,.001),top(end,-.001,plazaKerb-end[3]),top(a,-.001,plazaKerb-a[3]),0x716d66,S.concrete)
  }
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],c=rows[i]
    // The walking grid reads the slopes from these triangles.
    const n=Math.max(1,Math.ceil((c[0]-a[0])/(onPlate((a[0]+c[0])/2)?1:1.35)))
    for(let j=0;j<n;j++)slice(lerp(a,c,j/n),lerp(a,c,(j+1)/n))
  }
  if(!center)return
  // The handrails follow the raised rear edge and both access ramps.
  const guard=0x5d6b70,steel=0xb6bebe
  let prev
  for(const [a,c,n] of [[-plazaHalfPlate-plazaRamp,-plazaHalfPlate,3],
    [-plazaHalfPlate,plazaHalfPlate,8],[plazaHalfPlate,plazaHalfPlate+plazaRamp,3]]){
    for(let j=prev?1:0;j<=n;j++){
      const u=center+a+(c-a)*j/n
      const i=rows.findIndex(p=>p[0]>=u)
      const left=rows[i-1],right=rows[i]
      const q=lerp(left,right,(u-left[0])/(right[0]-left[0]))
      const at=(p,h)=>rear(p,.152,h)
      metal.bar(at(q,0),at(q,.06),.078,guard,S.steel,8)
      metal.bar(at(q,.052),at(q,1.016),.026,guard,S.steel,7)
      if(prev){
        for(const h of [.145,.541,.889,1.016]){
          metal.bar(at(q,h),at(prev,h),h===.889?.025:.017,h===.889?steel:guard,S.steel,6)
        }
      }
      prev=q
    }
  }
}

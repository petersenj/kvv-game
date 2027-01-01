import survey from '../../data/plaza-data.json' with {type:'json'}

// Origin just below the portico. Local x increases towards the Schlosshotel.
export const plazaOrigin=[134.78,1009.765],plazaYaw=Math.atan2(.355,.935)
const c=Math.cos(plazaYaw),s=Math.sin(plazaYaw)
export const toPlan=([x,z])=>[(x-plazaOrigin[0])*c-(z-plazaOrigin[1])*s,(x-plazaOrigin[0])*s+(z-plazaOrigin[1])*c]
export const fromPlan=([u,v])=>[plazaOrigin[0]+c*u+s*v,plazaOrigin[1]-s*u+c*v]
export const plazaSurvey=survey

export function plazaTrack(ids,i,key,choice){
  const east=['k98','k84'].includes(ids[i+1])||(i===ids.length-1&&!['k98','k84'].includes(ids[i-1]))
  const regional=[ids[i-1],ids[i+1]].includes('k1201')||(!ids[i+1]&&String(key).startsWith('S'))
  const options=east?[21,22]:[23,24]
  const ref=options.includes(+choice)?+choice:east?(regional?21:22):(regional?24:23)
  return {ref,options,east}
}
export function localZ(ref,u){
  const p=survey.tracks[ref]
  const j=p.findIndex(v=>v[0]>=u)
  const k=j<0?p.length-1:Math.max(1,j)
  const a=p[k-1],b=p[k]
  return a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0])
}
// A service starting or ending on the square still needs real rails under
// the rear of the train and up to the points behind the boarding area.
export function plazaTail(ref,dir){
  const east=ref<=22,u=east?-21:-63
  const line=survey.tracks[ref]
  return ((east?dir:-dir)>0?line.filter(p=>p[0]>u):line.filter(p=>p[0]<u).reverse()).map(fromPlan)
}

// The general alignment filter smooths over about a car length. Here the
// rails are already drawn from survey data. Keep the bogies on those rails
// with a short local average, blending at the west and east turnouts.
export function fitForecourt(service,x,z,spacing){
  for(const stop of service.stops){
    if(stop.id!=='k89')continue
    const ref=stop.railRef,line=survey.tracks[ref]
    for(let d=-203;d<=203;d++){
      const i=600+stop.pos+d
      const [u,v]=toPlan([x[i],z[i]])
      // Tracks on the square are individual running rails. The offset
      // between the tracks on the street must taper out before the fan.
      const gap=Math.min(1,Math.max(0,Math.max(-117-u,u-90)/42))
      spacing[i]*=gap*gap*(3-2*gap)
      const dist=Math.min(u-line[0][0],line.at(-1)[0]-u)
      if(dist<=0)continue
      const t=Math.min(dist/13,1),blend=t*t*(3-2*t)
      const rail=(localZ(ref,u-1.6)+2*localZ(ref,u)+localZ(ref,u+1.6))*.25
      const offset=(rail-v)*blend
      x[i]+=offset*s
      z[i]+=offset*c
    }
  }
}
export function plazaLegs({ref,east},connect){
  const u=east?-21:-63
  const stop=[u,localZ(ref,u)]
  const west=[stop,...survey.tracks[ref].filter(a=>a[0]<u).reverse()]
  const eastEnd=[stop,...survey.tracks[ref].filter(a=>a[0]>u)]
  if(ref<=22)west.push([-132,-49.1])
  if(ref===22)eastEnd.push([111.93,-8.68])
  for(const name of ['k91','k1201'])connect(name,west.map(fromPlan),p=>toPlan(p)[0]<-147)
  for(const name of ['k98','k84'])connect(name,eastEnd.map(fromPlan),p=>toPlan(p)[0]>132)
}

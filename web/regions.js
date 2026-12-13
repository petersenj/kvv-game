// The same signed tile coordinates as the offline survey. Group six by six
// so a train approaching a new district can fetch it in one small request.
const span=6,metres=192
const block=i=>Math.floor((i+span/2)/span)
export const districtKey=(i,j)=>block(i)+','+block(j)
export const layers=['ground-data','city-data','region-data','street-grades']

function area({x,z},radius,set){
  const first=block((x-radius)/metres),last=block((x+radius)/metres)
  const top=block((z-radius)/metres),bottom=block((z+radius)/metres)
  for(let i=first;i<=last;i++)for(let j=top;j<=bottom;j++)set.add(i+','+j)
}

// Keep all loaded surveys, bounded by the data in the offline edition.
// An outstanding map request can become essential if the player jumps there.
export function regions(catalogue,data,download,show,changed){
  const loaded=new Set(),pending=new Map(),failed=new Set()
  let track,distance,pace,required=[],ahead=[],complete=false,dirty=true
  function request(key){
    if(!catalogue[key]||loaded.has(key))return true
    if(!pending.has(key)&&!failed.has(key)){
      const task=download(catalogue[key]).then(parts=>{
        for(let i=0;i<layers.length;i++)Object.assign(data[layers[i]].tiles,parts[i])
        api.registerGround?.(parts[0])
        loaded.add(key)
        changed()
      }).catch(()=>failed.add(key)).finally(()=>{
        pending.delete(key)
        dirty=true
      })
      pending.set(key,task)
    }
    return false
  }
  function retry(){
    for(const key of required)failed.delete(key)
    dirty=true
  }
  function ready(sim,rate){
    // Recheck before and after each simulation step. Even Sprint at 8x
    // must not build a scene using missing heights on a slow connection.
    if(track!==sim.track||Math.abs(sim.s-distance)>=72||pace!==rate){
      track=sim.track
      distance=sim.s
      pace=rate
      const now=new Set(),next=new Set()
      area(track.frame(distance),950,now)
      const reach=Math.min(sim.service.end-distance,Math.max(1450,sim.v*rate*9+1350))
      for(let d=650;d<=reach+600;d+=650)area(track.frame(distance+Math.min(d,reach)),1150,next)
      required=[...now].filter(key=>catalogue[key])
      ahead=[...next].filter(key=>catalogue[key]&&!now.has(key))
      dirty=true
    }
    if(!dirty)return complete
    dirty=false
    let count=0,error=false
    for(const key of required){
      if(request(key))count++
      if(failed.has(key))error=true
    }
    complete=count===required.length
    if(complete){
      for(const key of ahead)request(key)
    }else show(count,required.length,error?retry:null)
    return complete
  }
  const api={ready,tile:(i,j)=>request(districtKey(i,j))}
  return api
}

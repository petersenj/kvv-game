import { streetLine } from './street-line.js'

// The green strip of Kriegsstraße between Karlstor and Mendelssohnplatz. The
// street was rebuilt until 2021, so young trees stand on both sides of the
// track. They come from the tree register, not from the older road data.
const line=streetLine([[-232.2,-241],[83.8,-242.3],[111.9,-241.6],[211.6,-236.5],[431.6,-234.1],[487.6,-235.2],
  [551.4,-239.5],[610.9,-246.6],[828.2,-282.1],[845,-284.3]])
export function onBoulevard(x,z){
  if(x<-232||x>845||z<-300||z>-215)return false
  const {u,v}=line.local(x,z)
  return u>0&&u<line.total&&Math.abs(v)<11
}

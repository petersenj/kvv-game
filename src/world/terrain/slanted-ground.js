import {elevationNear} from '../../track/gradients.js'
import {getRailGraph} from '../../network/sidetracks-graph.js'
import {crossingRise} from '../../network/slanted-crossings.js'

const ease=t=>t*t*(3-2*t)
// Level with the rails up to the edge of the track bed, then down to the
// road over the next few metres: 1 beside the rails, 0 on the open road.
export function crossingShare(x,z,beside=0){
  const rise=crossingRise(x,z,beside)
  if(!rise)return 0
  const graph=getRailGraph()
  let away=Infinity
  for(const edge of graph.nearby(x,z,5))if(edge.flags&1)away=Math.min(away,graph.project(edge,x,z).distance)
  return ease(rise)*ease(Math.max(0,Math.min(1,(5-away)/3)))
}
// The height of a road at a slanted crossing as a drop below 11.3 m, like
// streetGround in gradients.js. The road lies a centimetre below the paving.
export function slantedGround(x,z){
  // The grid of the terrain has a point every two metres.
  const share=crossingShare(x,z,3)
  return share?{share,drop:.034+.01-.241-elevationNear(x,z)}:undefined
}

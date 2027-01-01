import { trackWalls } from './roads/track-walls.js'
import { hedgeLines,hedgeWidth } from './roads/track-hedges.js'

// The outside camera stands to the right of the train. Walls and hedges there
// would hide the train, so it moves in front of them.
const points=[]
for(const [lines,half] of [[trackWalls,.12],[hedgeLines,hedgeWidth/2]])for(const line of lines)for(let i=1;i<line.length;i++){
  const [x,z]=line[i-1],[u,v]=line[i],n=Math.ceil(Math.hypot(u-x,v-z)/1.5)
  for(let j=0;j<=n;j++)points.push([x+(u-x)*j/n,z+(v-z)*j/n,half+.3])
}

// Largest lateral camera offset at a track frame. It eases in over a few metres.
export function cameraRoom({x,z,c,b}){
  let room=Infinity
  for(const [u,v,margin] of points){
    const dx=u-x,dz=v-z
    if(Math.abs(dx)>20||Math.abs(dz)>20)continue
    const side=dx*c+dz*b,along=Math.abs(dx*b-dz*c)
    if(side<1.5||side>6)continue
    room=Math.min(room,side-margin+Math.max(0,along-1.5)*.2)
  }
  return Math.max(1.75,room)
}

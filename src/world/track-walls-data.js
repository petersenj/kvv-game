import survey from '../data/track-walls.json' with {type:'json'}

export const {walls,hedges}=survey

// True if a wall, other than the excepted one, stands within reach of this point.
export function trackWallNear(x,z,reach,except){
  for(const {id,points}of walls)if(id!==except)for(let i=1;i<points.length;i++){
    const [a,c]=points[i-1],dx=points[i][0]-a,dz=points[i][1]-c
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1)))
    if((x-a-t*dx)**2+(z-c-t*dz)**2<reach*reach)return true
  }
  return false
}

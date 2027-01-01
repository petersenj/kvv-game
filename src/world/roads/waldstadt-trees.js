import trees from '../../data/waldstadt-trees.json' with {type:'json'}
import {alleeTrees as others,alleeTreeNear as nearOthers} from './register-trees.js'

// Trees along line 4 in Waldstadt, next to those on the other lines. Stadt
// Karlsruhe, Baumkataster, and bands read from the aerial photo, see
// scripts/build-waldstadt-trees.mjs. Heights and crowns are estimates.
const size=192,reach=9
export const alleeTrees=(ix,iz)=>[...others(ix,iz),...(trees[ix+','+iz]||[]).map(([x,z,h,w,form])=>
  ({x:x/10,z:z/10,height:h/10,width:w/10,pine:!!(form&1),near:!!(form&2),grove:!!(form&4)}))]

// The older tree data is coarser. It gives way where these trees stand.
const near=(x,z)=>{
  const ix=Math.floor(x/size),iz=Math.floor(z/size)
  for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++)
    if(trees[i+','+j]?.some(([u,v])=>Math.hypot(i*size+u/10-x,j*size+v/10-z)<reach))return true
  return false
}
export const alleeTreeNear=(x,z)=>near(x,z)||nearOthers(x,z)

import allee from '../../data/durlacher-allee-trees.json' with {type:'json'}
import wolfartsweier from '../../data/wolfartsweier-trees.json' with {type:'json'}

// Trees along Durlacher Allee between the bridge over the railway and the
// junction at Auer Straße, and along line 2 to Wolfartsweier. Stadt Karlsruhe, Baumkataster, see
// scripts/build-durlacher-allee-trees.mjs. Heights and crowns are estimates.
const size=192,reach=9
const trees={...allee}
for(const key in wolfartsweier)trees[key]=[...trees[key]||[],...wolfartsweier[key]]
export const alleeTrees=(ix,iz)=>(trees[ix+','+iz]||[]).map(([x,z,h,w,form])=>
  ({x:x/10,z:z/10,height:h/10,width:w/10,pine:!!(form&1),near:!!(form&2),grove:!!(form&4)}))

const planted=Object.entries(trees).flatMap(([key,rows])=>{
  const [ix,iz]=key.split(',').map(Number)
  return rows.map(([x,z])=>[ix*size+x/10,iz*size+z/10])
})
// The older tree data is coarser. It gives way where the register has trees.
export const alleeTreeNear=(x,z)=>planted.some(([u,v])=>Math.abs(u-x)<reach&&Math.abs(v-z)<reach&&Math.hypot(u-x,v-z)<reach)

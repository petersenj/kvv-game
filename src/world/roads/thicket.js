import {roundCrown} from '../foliage.js'
import {random,tint} from '../../rendering/geometry.js'

// An untrimmed hedge of shrubs: a closed body of leaves with an uneven top, and
// sprays that lean out of it at different heights. It reaches `half` metres to
// each side.
const greens=[0x5d7a38,0x6d8a42,0x4e6c34,0x7b8f48,0x66843c],foliage=22,size=192
export function thicket({d,ix,iz},height,points,half=1.2){
  const at=(p,offset,y)=>[p.x+p.nx*offset*half/1.2,y-p.drop,p.y+p.nz*offset*half/1.2]
  const rand=random(1+Math.abs(ix*65536+iz)+points.length)
  const tone=()=>tint(greens[Math.floor(rand()*greens.length)],.84+rand()*.32)
  const top=p=>height*(.7+.13*Math.sin((ix*size+p.x)*.43+(iz*size+p.y)*.31)+.09*Math.sin((ix*size+p.x)*1.13-(iz*size+p.y)*.9))
  for(let i=1;i<points.length;i++){
    const a=points[i-1],c=points[i],n=Math.max(1,Math.round(a.lengthToNext/1.5))
    const mix=t=>{
      const q={}
      for(const key of ['x','y','nx','nz','drop'])q[key]=a[key]+(c[key]-a[key])*t
      return q
    }
    const dx=(c.x-a.x)/a.lengthToNext,dz=(c.y-a.y)/a.lengthToNext
    for(let k=0;k<n;k++){
      const p=mix(k/n),q=mix((k+1)/n),h=top(p)*.8,g=top(q)*.8,colour=tint(tone(),.72),start=d.p.length
      for(const side of [-.62,.62])
        d.stamp('hedge',at(p,side,-.2),at(q,side,-.2),at(q,side,g),at(p,side,h),colour,foliage)
      d.stamp('hedge',at(p,-.62,h-.3),at(q,-.62,g-.3),at(q,.62,g-.3),at(p,.62,h-.3),colour,foliage)
      for(let j=0;j<5;j++){
        // Two low sprays, one to each side, and three over the top.
        const m=mix((k+rand())/n),side=j===4?0:j%2?1:-1,r=.8+rand()*.55,lean=.16*(rand()-.5)
        const low=j<2?-.15+rand()*.4:h*(.45+rand()*.2),high=j<2?h*(.6+rand()*.3):h+(.12+rand()*.28)*height
        const u=side*(j<2?.8+rand()*.3:.5),v=side*(j<2?.5:.1)
        const corner=(w,o,y)=>[m.x+w*dx+o*half/1.2*m.nx,y-m.drop,m.y+w*dz+o*half/1.2*m.nz]
        d.stamp(rand()<.5?'leaves':'oak',corner(-r,u-lean,low),corner(r,u+lean,low),corner(r,v+lean,high),corner(-r,v-lean,high),
          tone(),foliage,rand()<.5)
      }
      // Close the two ends with leaves across the hedge.
      for(const [end,o] of [[i===1&&!k&&p,-1],[i===points.length-1&&k===n-1&&q,1]])if(end){
        const y=top(end)
        for(const [out,w,high] of [[0,.62,y*.8],[.25,1.1,y*.75],[.1,.9,y*1.15]]){
          const corner=(u,v,t)=>{const [x,e,z]=at(end,u,v);return [x+o*t*dx,e,z+o*t*dz]}
          d.stamp(out?'leaves':'hedge',corner(-w,-.2,out),corner(w,-.2,out),corner(w,high,out*.4),corner(-w,high,out*.4),out?tone():colour,foliage)
        }
      }
      // Light the clump as one body, like the crown of a tree.
      const m=mix((k+.5)/n)
      roundCrown(d,start,m.x,m.y,h*.45-m.drop,2.4,height)
    }
  }
}

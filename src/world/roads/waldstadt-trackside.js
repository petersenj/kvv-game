import line from '../../data/waldstadt-line.json' with {type:'json'}
import {barrier} from './roads-objects.js'
import {roundCrown} from '../foliage.js'
import {S,random,tint} from '../../rendering/geometry.js'

// Fences, low noise walls and footpaths right beside the track of line 4 in
// Waldstadt. The road import leaves out everything within 7.1 m of a rail. See
// scripts/build-waldstadt-line.mjs.
const FENCE=1,WALL=2,HEDGE=3,RAILING=5,THICKET=7,size=192
const drawn={[FENCE]:41,[WALL]:42,[HEDGE]:40,[RAILING]:41}
const at=(p,offset,y)=>[p.x+p.nx*offset,y-p.drop,p.y+p.nz*offset]

// An untrimmed hedge of shrubs: a closed body of leaves with an uneven top, and
// sprays that lean out of it at different heights. It reaches 1.2 m to each side.
const greens=[0x5d7a38,0x6d8a42,0x4e6c34,0x7b8f48,0x66843c],foliage=22
function thicket({d,ix,iz},height,points){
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
        // Two low sprays, one to each side, and two over the top.
        const m=mix((k+rand())/n),side=j===4?0:j%2?1:-1,r=.8+rand()*.55,lean=.16*(rand()-.5)
        const low=j<2?-.15+rand()*.4:h*(.45+rand()*.2),high=j<2?h*(.6+rand()*.3):h+(.12+rand()*.28)*height
        const u=side*(j<2?.8+rand()*.3:.5),v=side*(j<2?.5:.1)
        const corner=(w,o,y)=>[m.x+w*dx+o*m.nx,y-m.drop,m.y+w*dz+o*m.nz]
        d.stamp(rand()<.5?'leaves':'oak',corner(-r,u-lean,low),corner(r,u+lean,low),corner(r,v+lean,high),corner(-r,v-lean,high),
          tone(),foliage,rand()<.5)
      }
      // Light the clump as one body, like the crown of a tree.
      const m=mix((k+.5)/n)
      roundCrown(d,start,m.x,m.y,h*.45-m.drop,2.4,height)
    }
  }
}

export function waldstadtTrackside(ctx,frames){
  const place=(x,y)=>({x,y,drop:ctx.drop?.(x,y)??0})
  for(const [kind,height,...path] of line.barriers[ctx.ix+','+ctx.iz]||[]){
    const points=[]
    for(let i=0;i<path.length;i+=2)points.push(place(path[i]/100,path[i+1]/100))
    frames(points)
    if(kind===THICKET)thicket(ctx,height/100,points)
    else barrier(ctx,drawn[kind],height/100,points,at)
  }
  for(const [width,x,z,u,v] of line.paths){
    if(Math.floor((x+u)/2/size)!==ctx.ix||Math.floor((z+v)/2/size)!==ctx.iz)continue
    const n=Math.ceil(Math.hypot(u-x,v-z)),points=[]
    for(let i=0;i<=n;i++)points.push(place(x+(u-x)*i/n-ctx.ix*size,z+(v-z)*i/n-ctx.iz*size))
    frames(points)
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],r=width/2
      ctx.b.quad(at(a,-r,.05),at(b,-r,.05),at(b,r,.05),at(a,r,.05),0xc4bfb2,S.concrete)
    }
  }
}

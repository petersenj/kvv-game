import { random } from '../rendering/geometry.js'

// Two different branch structures use the existing 512 x 454 areas in
// the scenery sheet. Per-spray colour comes from the mapped tree. These
// values give it sunlit shoots, darker undersides and little gaps between
// the leaf bunches, which carry through to the shadow map.
const tau=Math.PI*2
const palette=Array.from({length:256},(_,i)=>{
  const warm=i/255
  const red=Math.round(i*(.789+.232*warm)),blue=Math.round(i*(1.134-.248*warm))
  return 'rgb('+red+' '+i+' '+blue+')'
})
const green=n=>palette[Math.max(0,Math.min(255,Math.round(n)))]

function twig(p,x,y,u,v,r){
  const dx=u-x,dy=v-y,k=r/(Math.sqrt(dx*dx+dy*dy)||1)
  const a=dy*k,b=-dx*k
  p.beginPath()
  p.moveTo(x-a,y-b)
  p.lineTo(x+a,y+b)
  p.lineTo(u+a*.283,v+b*.283)
  p.lineTo(u-a*.283,v-b*.283)
  p.fillStyle=r>2?'#724832':'#69402b'
  p.fill()
}

function blade(p,x,y,r,s,angle,col){
  const c=Math.cos(angle),t=Math.sin(angle)
  const a=r*c,b=r*t,u=s*t,v=s*c
  p.beginPath()
  p.moveTo(x-a,y-b)
  p.quadraticCurveTo(x-u*1.623-a*.29,y+v*1.623-b*.29,x+a,y+b)
  p.quadraticCurveTo(x+u*1.49+a*.18,y-v*1.49+b*.18,x-a,y-b)
  p.fillStyle=green(col)
  p.fill()
}

function crown(p,r,dense){
  const shoots=[],count=dense?27:23
  const root=247+r()*18
  for(let i=0;i<count;i++){
    const theta=i*2.39996+r()*.217
    const radius=.213+.706*Math.sqrt(i/count)*(.889+r()*.149)
    const x=256+Math.cos(theta)*202*radius,y=224+Math.sin(theta)*174*radius
    const v=289+r()*98,u=root+(x-root)*(.074+r()*.294)
    const y0=403+r()*39
    twig(p,root,y0,u,v,1.26+r()*1.467)
    twig(p,u,v,x,y,1.113+r()*1.443)
    const reach=24+r()*22
    const light=98+r()*51+(329-y)*.127
    for(let k=0;k<11;k++){
      const a=i+k*2.411+r()*.712,t=Math.sqrt(r())*reach
      const q=x+t*Math.cos(a),z=y+t*Math.sin(a)*.947
      twig(p,x,y,q,z,.65+r()*.619)
      shoots.push([q,z,.638+r()*.516,light+(y-z)*.617+r()*36])
    }
  }
  // Separate undergrowth and tips so the bright side always has structure
  // while smaller twigs still show through along the outer silhouette.
  for(const [x,y,k,col] of shoots){
    for(let j=0;j<9;j++){
      const a=r()*tau,d=Math.sqrt(r())*22*k
      blade(p,x+Math.cos(a)*d,y+Math.sin(a)*d,7.492*k,4.417*k,a+.337,col*(.417+r()*.267))
    }
  }
  for(const [x,y,k,col] of shoots){
    const base=r()*tau
    for(let t=0;t<5;t++){
      const a=base+t*2.4+r()*.382,u=Math.cos(a),v=Math.sin(a)
      const size=(dense?16.713:20.424)*k*(.731+r()*.927)
      const sx=x+u*size,sy=y+v*size
      twig(p,x,y,sx,sy,.627)
      const n=dense?8:6
      for(let j=0;j<n;j++){
        const side=j%2===0?-1:1,along=.096+j/n
        const scale=k*(2.625+r()*4.171)
        const q=x+u*along*size-v*side*(2.69+r()*1.754)
        const z=y+v*along*size+u*side*(2.69+r()*1.754)
        if(q<9||q>503||z<9||z>445)continue
        const shade=col*.746+(y-z)*1.13+r()*86-19
        blade(p,q,z,scale,scale*(.311+r()*.399),a+side*(.57+r()*.856),shade)
      }
    }
  }
}

function fir(p,r){
  twig(p,128,510,128,5,4.317)
  for(let j=0;j<62;j++){
    const y=476-7.531*j,spread=y/478
    const base=(8+spread*105)*(.66+r()*.353)
    for(const side of [-1,1]){
      const length=base*(.733+.327*r()),x=128+side*length
      const dy=(r()-.47)*21+23*spread
      twig(p,128,y,x,y+dy,1.122+spread*1.74)
      const col=93+r()*67+(1-spread)*36
      for(let i=0;i<17;i++){
        const t=r(),u=128+length*t*side,v=y+dy*t
        const size=(.279+.76*r())*(14+spread*12)*(1.07-.38*t)
        const a=side>0?1.236:1.923
        for(let k=0;k<4;k++){
          const light=k===3
          const theta=a+(r()-.5)*.873+(light?Math.PI:0)
          const scale=(light?.342:.642)*size
          blade(p,u+Math.cos(theta)*scale*.66,v+Math.sin(theta)*scale*.77,scale,
            .654+1.267*r(),theta,col*(light?1.411:.759+r()*.377))
        }
      }
    }
  }
}

export function paintTrees(p,tile){
  tile('leaves',()=>crown(p,random(1657487),false))
  tile('oak',()=>crown(p,random(981211),true))
  tile('fir',()=>fir(p,random(177407)))
}

// Position along the axis of a street (u) and beside it (v) in metres.
export function streetLine(axis){
  const chain=[0]
  for(let i=1;i<axis.length;i++)chain.push(chain[i-1]+Math.hypot(axis[i][0]-axis[i-1][0],axis[i][1]-axis[i-1][1]))
  return {
    chain,total:chain.at(-1),
    world(u,v){
      let i=1
      while(i<axis.length-1&&chain[i]<u)i++
      const [a,b]=axis[i-1],[c,d]=axis[i],l=chain[i]-chain[i-1],dx=(c-a)/l,dz=(d-b)/l,t=u-chain[i-1]
      return [a+t*dx+v*dz,b+t*dz-v*dx]
    },
    local(x,z){
      let best=Infinity,u=0,v=0
      for(let i=1;i<axis.length;i++){
        const [a,b]=axis[i-1],l=chain[i]-chain[i-1],dx=(axis[i][0]-a)/l,dz=(axis[i][1]-b)/l
        const t=Math.max(0,Math.min(l,(x-a)*dx+(z-b)*dz)),d=Math.hypot(x-a-t*dx,z-b-t*dz)
        if(d<best){best=d;u=chain[i-1]+t;v=(x-a)*dz-(z-b)*dx}
      }
      return {u,v}
    }
  }
}

// Approximate the motorway cutting beneath the shared tram and road bridge.
// The measured ground contains isolated returns from the upper deck.
const profile=[
  [-100,12.7],[-70,12.3],[-50,11.8],[-40,11.4],[-30,10.8],
  [-20,10.1],[-10,9.5],[0,9.3],[10,9.7],[20,10.15],
  [30,10.5],[40,10.8],[60,11.1],[100,11.2]
]
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}

function section(x,z){
  const u=x-3800,v=z-83
  const along=.722*u-.692*v,side=.692*u+.722*v
  const weight=smooth((100-Math.abs(along))/65)*smooth((40-Math.abs(side))/19)
  let i=1
  while(i<profile.length-1&&along>profile[i][0])i++
  const a=profile[i-1],b=profile[i]
  const t=Math.max(0,Math.min(1,(along-a[0])/(b[0]-a[0])))
  const height=a[1]+(b[1]-a[1])*t+Math.max(-.035,Math.min(.035,-along*.0013))*side
  return {weight,height}
}

export function durlachRoadDrop(x,z,height){
  const q=section(x,z)
  return .75*q.weight*smooth((2.2-Math.abs(height-q.height))/1.2)
}

export function durlachGround(grid,ix,iz,n){
  if(ix<19||ix>20||iz< -1||iz>0)return
  const plane=n*n
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const q=section(ix*192+2*x,iz*192+2*z)
    if(!q.weight)continue
    const i=z*n+x,original=11.3-grid[i]*.05
    const target=q.height-.91
    grid[i]=Math.round((11.3-original+(original-target)*q.weight)/.05)
    if(grid.length>plane){
      const height=11.3-grid[plane+i]*.05
      grid[plane+i]+=Math.round(durlachRoadDrop(ix*192+2*x,iz*192+2*z,height)/.05)
    }
  }
}

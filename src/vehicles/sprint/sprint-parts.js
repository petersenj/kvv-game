import { S, canvas } from '../../rendering/geometry.js'

// The running rail is 70 mm above the track frame. Low entrances line up
// with the network's low-floor cars. All longitudinal distances run aft.
export const length=20, flank=1.285, sill=.43, end=4.32
export const pearl=0xf5f8fa, scarlet=0xe01732, trim=0x202c38
export const seal=0x0b121a, steel=0x8999a6, frost=0xe6f7ff
export const sides=[-1,1]
export const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))

// Inset glass with a rolled black edge and an inner liner. The corners use
// matching vertex counts, so the reveal is watertight even on moving doors.
export function pane(body,glass,side,x,y,z,w,h,r=.1,rim=.055){
  const ring=(depth,inset,radius)=>{
    const pts=[]
    for(let i=0;i<4;i++)for(let j=0;j<=4;j++){
      const angle=(i+j/4)*Math.PI/2
      pts.push([x+side*depth,y+(i<2?1:-1)*(h/2-inset-radius)+radius*Math.sin(angle),
        z+(i===0||i===3?1:-1)*(w/2-inset-radius)+radius*Math.cos(angle)])
    }
    return pts
  }
  const outer=ring(0,0,.001),rubber=ring(.006,rim*.68,r+.008),lip=ring(-.006,rim,r)
  body.loft([outer,rubber,lip],seal,S.rubber)
  body.loft([lip,ring(-.068,rim-.005,r+.016)],0x515e69,S.cab)
  body.loft([ring(-.068,rim-.005,r+.016),ring(-.068,0,.001)],0xd6dce1,S.cab)
  glass.fan(lip,0x1e3444,S.window)
}

export function codeDisplay(service){
  let line,destination
  const screen=canvas(1280,212,()=>{})
  const g=screen.image.getContext('2d')
  function set(code,dest){
    if(line===code&&destination===dest)return
    line=code;destination=dest
    g.fillStyle='#061017';g.fillRect(0,0,1280,212)
    g.textBaseline='middle'
    const split=Math.min(338,120+String(code).length*49)
    g.fillStyle='#f04546';g.fillRect(14,15,split-14,182)
    g.textAlign='center';g.fillStyle='#fff9ea';g.font='800 137px Inter'
    g.fillText(code,split/2+6,108,split-34)
    g.textAlign='left';g.fillStyle='#f6fdff';g.font='600 177px Barlow'
    g.shadowColor='#9dcdfa';g.shadowBlur=6
    g.fillText(dest||'Sonderfahrt',split+25,101,1231-split)
    g.shadowBlur=0
    g.fillStyle='rgba(2,7,10,.34)'
    for(let x=0;x<1280;x+=7)g.fillRect(x,0,1.3,212)
    for(let y=0;y<212;y+=7)g.fillRect(0,y,1280,1.3)
    screen.needsUpdate=true
  }
  set(service.id,service.destination)
  return {screen,set}
}

export function wordmark(){
  return canvas(1024,176,g=>{
    g.transform(1,0,-.214,1,39,0)
    g.fillStyle='#d71935'
    for(let i=0;i<3;i++){
      const x=6+i*45
      g.beginPath()
      g.moveTo(x,139);g.lineTo(x+28,139);g.lineTo(x+99,37);g.lineTo(x+63,37)
      g.closePath();g.fill()
    }
    g.fillStyle='#162430';g.font='900 154px Inter';g.fillText('SPRINT',208,144,492)
    g.fillStyle='#d71935';g.font='550 136px Inter';g.fillText('320',718,142,252)
  })
}

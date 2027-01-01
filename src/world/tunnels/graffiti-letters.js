// A brush alphabet for the graffiti. Every letter is a set of strokes on a
// grid ten units high, with its width in front. Strokes marked ~ are curves
// through their points. Lower case becomes small capitals.
const glyphs={
  A:'7|0,10 3.3,0|3.3,0 7,10|.6,6.9 6.9,6.3',
  B:'6.8|.8,0 .8,10|~0,.3 4.8,.2 6.2,2.4 4.4,4.7 1,4.9|~1,4.9 5.4,5 6.9,7.4 5,9.8 0,9.8',
  C:'6.6|~6.6,2 4.4,.1 1.4,1.2 .1,5 1.3,8.8 4,10 6.7,8.2',
  D:'7|.9,0 .9,10|~0,.2 4.4,.5 6.9,4.8 4.8,9.3 0,9.8',
  E:'6.2|.9,0 .7,10|0,.5 6.2,.1|.7,5.1 5.3,4.6|.3,9.7 6.6,9.4',
  F:'6|.9,0 .7,10.4|0,.5 6.3,.1|.7,5.2 5.2,4.7',
  G:'7|~6.6,2 4.4,.1 1.4,1.2 .1,5 1.3,8.8 4,10 6.6,8.4|6.5,10 6.5,5.4|3.6,5.6 7.3,5.3',
  H:'6.8|.8,0 .6,10|6.2,0 6.2,10|.6,5.4 6.4,4.7',
  I:'2.4|1.2,0 1.2,10',
  J:'5.4|1.6,.4 5.8,.1|~4.4,.4 4.5,6.8 3.2,9.6 .2,8.6',
  K:'6.8|.8,0 .8,10|6.6,0 1.2,5.8|2.2,4.8 7.2,10.2',
  L:'5.8|.9,0 .8,10|.3,9.6 6.3,9.2',
  M:'8.4|.7,10 1.4,0|1.2,0 4.2,6.6|4.2,6.6 7,0|6.9,0 7.8,10',
  N:'7|.7,10 .8,0|.7,0 6.2,10|6.3,10 6.4,0',
  O:'7|~3.5,.1 .9,1.6 .1,5 1,8.5 3.5,9.9 6,8.5 6.9,5 6.1,1.6 3.5,.1',
  P:'6.4|.8,0 .8,10.3|~0,.3 4.9,.3 6.5,2.9 4.8,5.6 1,5.9',
  Q:'7.2|~3.5,.1 .9,1.6 .1,5 1,8.5 3.5,9.9 6,8.5 6.9,5 6.1,1.6 3.5,.1|4,6.8 7.8,10.6',
  R:'6.8|.8,0 .8,10|~0,.3 4.9,.3 6.4,2.7 4.8,5.2 1,5.5|2.8,5.4 7.2,10.2',
  S:'6.4|~6.2,1.6 3.8,.1 .8,1.3 .8,3.6 3.4,4.9 5.9,6.4 5.6,8.9 3,10 0,8.6',
  T:'6.4|-.2,.7 6.8,.1|3.3,.4 3.1,10.3',
  U:'6.8|~.7,0 .6,5.6 1.5,9 3.6,9.9 5.6,8.8 6.3,5.6 6.2,0',
  V:'6.8|.1,0 3.5,10|3.4,10 7,0',
  W:'9|0,0 2,10|2,10 4.4,3|4.4,3 6.7,10|6.7,10 9,0',
  X:'6.8|.2,0 6.7,10|6.7,0 .1,10',
  Y:'6.6|0,0 3.4,5.4|6.8,0 3.2,5.6|3.3,5 3.2,10.3',
  Z:'6.6|.1,.5 6.7,.1|6.3,.3 .4,9.8|0,9.8 7,9.4',
  0:'6.4|~3.2,.1 .8,1.6 .1,5 .9,8.5 3.2,9.9 5.5,8.5 6.3,5 5.6,1.6 3.2,.1',
  1:'4|.2,2.6 2.6,0|2.5,0 2.5,10.2',
  2:'6.2|~.2,2 2.8,.1 5.6,1.4 5,4.6 .4,9.6|.1,9.7 6.6,9.3',
  3:'6|~.2,1.4 3.4,.1 5.6,2 4.6,4.4 2,4.8|~2,4.8 5.6,5.4 5.9,8 3.4,10 0,8.8',
  4:'6.6|4.4,0 .1,6.6|0,6.8 7,6.3|4.9,3 4.7,10.3',
  5:'6.2|.9,.4 6.2,0|.9,.2 .6,4.8|~.5,4.6 4.2,4 6,6.6 4.4,9.6 0,9.2',
  6:'6.4|~5.6,.8 2.2,1.4 .2,5.6 1.2,9.2 4,9.8 6.2,7.4 4.6,4.8 .8,6',
  7:'6|-.1,.5 6.2,.1|5.9,.2 1.9,10.3',
  8:'6.4|~3.2,4.6 .8,2.8 3.2,.1 5.6,2.6 3.2,4.6 .2,7.4 3.2,10 6.2,7.4 3.2,4.6',
  9:'6.4|~5.7,4.2 2.4,5.3 .3,2.9 2.6,.1 5.6,1.4 6.1,5 4.6,9 1,10',
  '-':'4.6|.4,5.4 4.3,4.8','!':'2.4|1.4,0 1.1,6.4|1,9 1.1,10.2','.':'2|1,9 1,10.1','&':'7|~6.6,9.8 1.6,3.4 2.6,.2 4.6,1.8 .4,6.6 2.6,9.8 6.8,5.6'
}
const letter=c=>{
  const base=({Ä:'A',Ö:'O',Ü:'U'})[c]||c,[width,...strokes]=(glyphs[base]||glyphs['-']).split('|')
  const list=strokes.map(s=>({curved:s[0]==='~',points:s.replace('~','').split(' ').map(p=>p.split(',').map(Number))}))
  // The dots of an umlaut are two short strokes above the letter.
  if(base!==c)for(const x of [.24,.72])list.push({dot:true,points:[[width*x,-3],[width*x+.3,-2.1]]})
  return {width:+width,strokes:list}
}

function sampled({points,curved}){
  const out=[],at=i=>points[Math.max(0,Math.min(points.length-1,i))]
  const closed=curved&&points.length>2&&at(0).every((v,i)=>v===points.at(-1)[i])
  for(let i=0;i<points.length-1;i++)for(let k=0;k<8;k++){
    const t=k/8,b=at(i),c=at(i+1)
    const a=closed&&!i?points.at(-2):at(i-1),d=closed&&i===points.length-2?points[1]:at(i+2)
    out.push(b.map((v,j)=>curved?
      .5*(2*v+(c[j]-a[j])*t+(2*a[j]-5*v+4*c[j]-d[j])*t*t+(3*v-a[j]-3*c[j]+d[j])*t**3):v+(c[j]-v)*t))
  }
  out.push(points.at(-1))
  return {line:out,closed}
}

// Outline of a brush stroke. Straight strokes flare towards slanted ends,
// curves change their weight with the direction like a broad nib.
function brush(line,weight,{curved,closed}){
  const n=line.length-1,left=[],right=[]
  for(const [i,[x,y]]of line.entries()){
    const a=line[i?i-1:closed?n-1:0],b=line[i<n?i+1:closed?1:n]
    let dx=b[0]-a[0],dy=b[1]-a[1]
    const l=Math.hypot(dx,dy)||1
    dx/=l;dy/=l
    const end=Math.abs(2*i/n-1)
    const w=weight*.5*(curved?.8+.36*Math.abs(dx*.5+dy*.86)+(closed?0:.2*end**4):.8+.42*end**2.4)
    const cut=closed||i&&i<n?0:.32*w
    left.push([x-dy*w+dx*cut,y+dx*w+dy*cut]);right.push([x+dy*w-dx*cut,y-dx*w-dy*cut])
  }
  const ring=[...left,...right.reverse()]
  // Equal winding lets overlapping strokes fill as one shape.
  const area=ring.reduce((sum,[x,y],i)=>{const [u,v]=ring[(i+1)%ring.length];return sum+x*v-u*y},0)
  return area<0?ring.reverse():ring
}

const bends={
  arc:(t,v)=>[-20*Math.sin(Math.PI*t)+8,1],
  swell:t=>[0,.8+.27*Math.sin(Math.PI*t)],
  wave:t=>[12*Math.sin(2*Math.PI*t),1],
  wedge:t=>[0,1.1-.32*t],
  dip:t=>[0,1.1-.3*Math.sin(Math.PI*t)]
}
export const styles=Object.keys(bends)

// Letters of one line of text inside a box, as polygons and centre lines.
export function writing(text,{x,y,w,h},r,style,bold=1){
  const chars=[...text.toUpperCase()].map((c,i)=>{
    const small=[...text][i]!==c&&c!=='ß'
    return {...letter(c),size:small?.84:1}
  })
  const gap=.4,total=chars.reduce((sum,c)=>sum+c.width*c.size+gap,-gap)
  const scale=Math.min(w/total,h*.165)
  let at=x+(w-total*scale)/2
  return chars.map((c,index)=>{
    const wide=c.width*c.size*scale,weight=Math.min(h*.27,scale*2.35)*c.size*bold
    const lean=(r()-.62)*.2,turn=(r()-.5)*.13,hop=(index%2?1:-1)*h*.025,left=at
    at+=wide+gap*scale
    const place=([u,v])=>{
      let px=(u/c.width-.5)*wide,py=(v/10-1)*h*c.size
      px-=py*lean
      ;[px,py]=[px-py*turn,py+px*turn]
      px+=left+wide/2
      const t=Math.max(0,Math.min(1,(px-x)/w)),[shift,stretch]=bends[style](t)
      return [px,y+h+hop+shift+py*stretch]
    }
    const strokes=c.strokes.map(s=>{
      const {line,closed}=sampled(s),path=line.map(place)
      return {path,ring:brush(path,s.dot?weight*.95:weight,{curved:s.curved,closed})}
    })
    return {strokes,weight}
  })
}

// A tapering line with an arrowhead.
export function arrow(points,weight){
  const {line}=sampled({points,curved:true}),n=line.length-1,left=[],right=[]
  for(const [i,[x,y]]of line.entries()){
    const a=line[Math.max(0,i-1)],b=line[Math.min(n,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1
    const w=weight*(.18+.4*i/n),nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l
    left.push([x+nx*w,y+ny*w]);right.push([x-nx*w,y-ny*w])
    if(i<n)continue
    const dx=ny*weight,dy=-nx*weight
    left.push([x+nx*weight*1.15-dx*.35,y+ny*weight*1.15-dy*.35],[x+dx*1.5,y+dy*1.5],[x-nx*weight*1.15-dx*.35,y-ny*weight*1.15-dy*.35])
  }
  return [...left,...right.reverse()]
}

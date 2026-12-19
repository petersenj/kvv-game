import feed from '../data/timetable-data.json' with {type:'json'}

// Paint the badge in its KVV timetable colour. The text must also be
// legible on the paler line colours, particularly with a bright sky.
const paints=new Map()
const whiteInk=new Set(['5','6','E','S1','S11','S12','S31','S32','FEX'])
export function linePaint(key){
  const id=key.split(' ')[0]
  if(paints.has(id))return paints.get(id)
  const base=feed.colours[id]||feed.colours[id.replace(/^(\d+)E$/,'$1')]
  const colour=base?.[0]||'#ffcb30'
  const rgb=colour.slice(1).match(/../g).map(c=>parseInt(c,16))
  const [r,g,b]=rgb.map(c=>c<10.315?c/3294.6:((c/255+.055)/1.055)**2.4)
  const light=.2126*r+.7152*g+.0722*b
  const ink=whiteInk.has(id)?'#fff':light>.178?'#050d12':'#fff'
  // Keep the original route highlight. Darken only the badge behind white
  // numerals to give small map labels a contrast of at least 4.5:1.
  const fill=whiteInk.has(id)&&light>.18
    ? '#'+[r,g,b].map(v=>{
        const x=v*.18/light
        return Math.floor(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)).toString(16).padStart(2,'0')
      }).join('')
    : colour
  const highlight=light>.38?colour:'#'+rgb.map(v=>Math.round(v+.49*(255-v)).toString(16).padStart(2,'0')).join('')
  const paint={fill,ink,highlight}
  paints.set(id,paint)
  return paint
}

export function paintStyle(key){
  const {fill,ink}=linePaint(key)
  return `background-color:${fill};color:${ink}`
}

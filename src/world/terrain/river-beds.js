import { inflateBytes } from '../../shared/packed-data.js'
import data from '../../data/river-beds.json' with {type:'json'}

// The height survey often includes bridge decks and drops narrow channels.
// A river then runs across a dam at road level. River-beds.json holds the
// corrected heights around these places in the 5 cm units of the survey:
// node scripts/build-river-beds.mjs
export function riverBeds(grid,ix,iz){
  const packed=data.tiles[ix+','+iz]
  if(!packed)return
  const bytes=inflateBytes(packed),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  // Lower only. The planes for streets and bridge decks stay as surveyed.
  for(let i=0;i<bytes.length;i+=4){
    const k=view.getUint16(i,true)
    grid[k]=Math.max(grid[k],view.getInt16(i+2,true))
  }
}

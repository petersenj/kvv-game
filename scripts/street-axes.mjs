// Export the same decoded centre lines as the renderer, in the same order.
// Fragments share end nodes in sixteenths of a metre, including tile cuts.
import {reader} from '../src/world/roads/roads-reader.js'
import tiles from '../src/data/roads-data.json' with {type:'json'}
const paths=[]
for(const [key,data] of Object.entries(tiles)){
  const [ix,iz]=key.split(',').map(Number)
  const read=reader(data)
  read.byte()
  while(read.more()){
    const kind=read.byte()
    if(kind<32){
      for(let n=read.count()+1;n;n--)read.skip(3*read.count())
    }else if(kind<64){
      const width=read.byte(),flags=read.byte(),points=read.path()
      if(points.length>1&&(kind<=34||kind>=48&&kind<=54)){
        paths.push([ix,iz,kind,width,flags,points.map(p=>[p.x+192*ix,p.y+192*iz])])
      }
    }else if(kind===80)read.skip(144)
    else read.skip([64,65,69,70,73,74,76].includes(kind)?5:4)
  }
}
process.stdout.write(JSON.stringify(paths))


import { random } from '../rendering/geometry.js'
import { mappedPlatforms } from '../stations/tram/station-data.js'
import { trackWallNear } from './track-walls-data.js'
import { sheets,spray } from './tunnels/graffiti.js'

// Pieces on the walls behind the platforms in Hagsfeld and Friedrichstal, on
// the side of the tram. Paint is a little in front of the panels, while the posts of a noise
// barrier stand out of it.
const sites=[['k3301','Hagsfeld Jenaer Straße'],['k233','Hagsfeld Geroldsäcker'],['k3102','Hagsfeld Bahnhof'],
  ['08215:32704','Friedrichstal St-Riquier-Platz'],['08215:32743','Friedrichstal Mitte'],
  // The walls end before the platforms of this stop.
  ['08215:33079','Friedrichstal Nord',46]]
const raise={concrete:.14,stone:.1,metal:.095}
const top=2.2
// The railway platforms at Friedrichstal are behind the wall.
const railway={'08215:32704':['1','2']}

// The rows of a wall beside the platforms of one stop.
function stretches(walls,platforms,[ox,oz],beyond=6){
  const near=q=>platforms.some(([x,z,,length])=>Math.hypot(q.x-x,q.z-z)<length*.5+beyond)
  const found=[]
  for(const {id,kind,height,runs}of walls){
    if(!raise[kind]||height<2.25)continue
    for(const run of runs){
      // Both platforms are on the side of the tram. Take the clearer one.
      const mid=run[run.length>>1],side=q=>(q[0]-mid.x)*mid.nx+(q[1]-mid.z)*mid.nz
      const d=Math.sign(platforms.map(side).sort((a,b)=>Math.abs(b)-Math.abs(a))[0])
      const u=d*raise[kind]
      // The normal is to the right of the way. Its text runs from left to
      // right for a reader on that side.
      let rows=[]
      for(const q of [...run,null]){
        // Mapped walls can overlap at their ends. Leave out the rear one.
        if(q&&near(q)&&!trackWallNear(ox+q.x+d*.9*q.nx,oz+q.z+d*.9*q.nz,.85,id))
          rows.push({x:q.x+u*q.nx,z:q.z+u*q.nz,rail:q.rail,top:Math.min(top,height-.3)})
        else{
          if(rows.length>3)found.push({rows,mirrored:d<0})
          rows=[]
        }
      }
    }
  }
  return found
}

// Spread the pieces evenly. One needs three panels of up to two metres.
function placements(site,runs){
  const count=sheets[site].pieces.length,segments=3,r=random(sheets[site].seed)
  const panels=runs.reduce((n,{rows})=>n+rows.length-1,0)
  for(let gap=Math.floor((panels-count*segments)/count);gap>=0;gap--){
    const works=[]
    let wait=gap>>1
    for(const {rows,mirrored}of runs){
      let from=0
      while(works.length<count){
        from+=wait
        if(from+segments>rows.length-1){wait=Math.max(0,from-rows.length+1);break}
        const a=rows[from],c=rows[from+segments],length=Math.hypot(c.x-a.x,c.z-a.z)
        if(length<4.6){from++;wait=0;continue}
        const height=length/4
        works.push({site,index:works.length,rows,mirrored,from,segments,height,
          foot:Math.min(a.top-height,.5+r()*.22)})
        from+=segments;wait=gap
      }
    }
    if(works.length===count)return works
  }
  return []
}

// The walls are given relative to x and z, the platforms in world coordinates.
export function wallGraffiti(root,walls,[x,z],mat){
  const works=[]
  for(const [stop,site,beyond]of sites){
    const platforms=mappedPlatforms[stop].filter(p=>!railway[stop]?.includes(p[8])).map(([u,v,...rest])=>[u-x,v-z,...rest])
    works.push(...placements(site,stretches(walls,platforms,[x,z],beyond)))
  }
  spray(root,works,mat)
}

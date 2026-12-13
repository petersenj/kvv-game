import * as T from 'three'
import { unzlibSync } from 'fflate'
import data from './city-data.json' with {type:'json'}
import { cityMaterial } from './city-facades.js'
import { reliefDrop,reliefTile } from './relief.js'

const tileSize=192, ground=11.5
// Facade families in scripts/build-city.py. Styles 16+ are roof finishes.
const PLAIN=0,GARAGE=1,HOUSE=2,PERIOD=3,FLATS=4,OFFICE=5,HALL=6,CHURCH=7,CIVIC=8,
  GLASS=9,STATION=10,TANK=11,CANOPY=12
const bayWidth=[3,2.9,3.13,2.85,3.26,2.44,4.7,4.35,3.44,2.01,4.65,5,4]
const plaster=[0xe9e3d7,0xd1c8b7,0xd9c19b,0xecd5b4,0xddd5c1,0xe4c3b0,0xbfb5aa,0xe7e0ce,
  0xc3c6b8,0xece7df,0xe4dfda,0xc0c8cc,0xe3cc99,0xe1cebe,0xd8adaa,0xc4b49e]
const stucco=[0xe6cf9b,0xd8ad8a,0xd9bc98,0xe9d2a4,0xc79875,0xe9decd,0xbdb7a5,0xd4b2a1,
  0xddcdb3,0xe6cfb2,0xd6ac8b,0xe3dac5,0xe2dfd1]
const mineral=[0xbcbbb5,0xcecec6,0xa0a39d,0xdbcdbb,0xccc6b9,0xaaa9a1,0x969da0,0xd6d2c5]
const stone=[0xa47559,0xc39878,0xc8ae8a,0xb88b6b,0xc3a589,0xb68b70]
const cladding=[0xa8aaa6,0xd5d6d3,0x8c9496,0xbdbfb9,0x747f84,0x929d9f]
const clay=[0x944f37,0x8a4c38,0xa75a40,0x89503c,0x9b563c,0xb96945,0x73463d,0xaf6242]
const slate=[0x595757,0x535657,0x66696b,0x5d5b5c,0x695950,0x604e49]
const flatRoof=[0x818077,0x727572,0x8d8982,0x8a908e,0x6a6e6f,0x9c9b95]
const shopTrim=[0x4a6264,0x5c3940,0x32484f,0x877150,0x6f4737,0x3f5846,0x3c4656,0x7d3e2d]
const cutStone=[0xd4c4ae,0xe5d6bd,0xc3b7a4,0xd3c6b3,0xe6dbca,0xd9c8b3]

function appearance(style,seed,floor,flags=0,paint=0,roofColour=0) {
  let wall=flags&7
  const cover=(flags>>3)&7
  if(!wall){
    if(style===TANK || style===CANOPY || (style===HALL && seed%3===0))wall=3
    else if(style===OFFICE || style===GLASS || style===FLATS && seed%3===0)wall=5
    else if(style===CIVIC || style===PERIOD && seed%7===1)wall=1
    else if(style===HALL && seed%5===1)wall=2
  }
  const palette=wall===1 ? (style===CHURCH ? stone : stucco)
    : wall===2 ? [0xa95840,0x94604f,0xaf6b50,0x9d6450] : wall===4 ? [0x886248,0x736351]
    : wall===3 ? cladding : style===PERIOD ? stucco
    : [PLAIN,GARAGE,HALL,OFFICE,GLASS,TANK,CANOPY].includes(style) ? mineral : plaster
  const pitch=cover || (style===CHURCH || seed%5===1 ? 2 : 1)
  const roofPalette=pitch===2 ? slate : pitch===3 ? cladding : pitch===5 ? [0x757b48]
    : pitch===6 ? [0x739598] : pitch===7 ? stone : pitch===4 ? flatRoof : clay
  return {style,seed,floor,wall,cover,pitch,
    paint:paint || palette[seed%palette.length],
    roof:roofColour || roofPalette[(seed*59+3)%roofPalette.length],
    flat:roofColour || flatRoof[(seed*23+1)%flatRoof.length]}
}

function tileGroup(ix,iz){
  const group=new T.Group()
  group.position.set(ix*tileSize,ground,iz*tileSize)
  group.userData.buildings=0
  group.userData.relief=!!reliefTile(ix,iz)
  return group
}

// Plain surfaces in the model are either steel structure below a curved
// station roof, or the concrete walls and ceiling of a tram passage.
const frameSteel=appearance(PLAIN,0,3,3|(3<<3),0x52646c,0x596971)
const passageConcrete=appearance(PLAIN,0,3,5|(4<<3),0x9b9891,0x818482)

// Each polygon gets a hard normal and a continuous set of window bays across
// all of its triangles. The entire streamed tile uses a single opaque draw.
class CityMesh {
  constructor(vertexCount,indexCount){
    this.position=new Float32Array(vertexCount*3)
    this.foundationY=new Float32Array(vertexCount)
    this.trimBase=[]
    this.normal=new Int8Array(vertexCount*3)
    this.uv=new Float32Array(vertexCount*2)
    this.surface=new Uint8Array(vertexCount*4)
    this.detail=new Uint8Array(vertexCount*4)
    this.index=vertexCount>65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount)
    this.vertices=0
    this.indices=0
    this.trim=[]
  }
  point(x,y,z){
    const i=3*this.vertices++
    this.position[i]=x
    this.position[i+1]=y
    this.position[i+2]=z
  }
  // Keep the roof and every window band horizontal. Extend the foot of
  // the walls into the slope where one corner is below the entrance.
  foundation(group,first,details){
    if(!group.userData.relief||first>=this.vertices)return
    const p=this.position,end=this.vertices*3,{x,z}=group.position
    let low=Infinity,high=-Infinity
    for(let i=first*3;i<end;i+=3){
      const depth=reliefDrop(x+p[i],z+p[i+2])
      low=Math.min(low,depth)
      high=Math.max(high,depth)
    }
    if(high===0&&low===0)return
    const floor=low+.38*(high-low)
    // Keep facade shading, ground-floor windows and shop lights relative
    // to the entrance, even when a building sits high above Karlsruhe.
    this.foundationY.fill(-floor,first,this.vertices)
    for(let i=first*3+1;i<end;i+=3)p[i]-=p[i]<.15?high+.12:floor
    for(let i=details;i<this.trim.length;i+=11){
      this.trimBase[i/11]=-floor
      this.trim[i+6]-=floor
      this.trim[i+8]-=floor
    }
  }
  fan(first){
    for(let i=first+2;i<this.vertices;i++){
      this.index[this.indices++]=first
      this.index[this.indices++]=i-1
      this.index[this.indices++]=i
    }
  }
  face(first,building,roof=false,entry=-1,retail=false){
    const {position:p,normal,uv,surface,detail,vertices:end}=this
    const {seed,floor,wall}=building
    let style=building.style
    // Newell's normal also works when the first few corners are collinear.
    let nx=0,ny=0,nz=0,bottom=Infinity,top=-Infinity
    for(let i=3*first,j=3*(end-1);i<3*end;j=i,i+=3){
      nx+=(p[j+1]-p[i+1])*(p[j+2]+p[i+2])
      ny+=(p[j+2]-p[i+2])*(p[j]+p[i])
      nz+=(p[j]-p[i])*(p[j+1]+p[i+1])
      bottom=Math.min(bottom,p[i+1])
      top=Math.max(top,p[i+1])
    }
    const len=Math.sqrt(nx*nx+ny*ny+nz*nz)||1
    nx/=len; ny/=len; nz/=len
    if(!nx && !ny && !nz)ny=1
    if(roof && ny<0){nx=-nx;ny=-ny;nz=-nz}
    const slope=Math.sqrt(nx*nx+nz*nz)
    const tx=slope>.001 ? nz/slope : 1,tz=slope>.001 ? -nx/slope : 0
    let colour=building.paint
    const salt=(seed*173+Math.round(p[first*3]*7+p[first*3+2]*19))&255
    let rows=0,door=0
    if(roof){
      const flat=slope<.08 && (!building.cover || building.cover===4)
      style=16+(flat ? 4 : building.pitch)
      colour=flat ? building.flat : building.roof
      for(let i=first;i<end;i++){
        const x=p[3*i],y=p[3*i+1],z=p[3*i+2]
        uv[2*i]=tx*x+tz*z
        uv[2*i+1]=ny*(tz*x-tx*z)+slope*y
      }
    }else{
      let left=Infinity,right=-Infinity,leftTop=bottom,rightTop=bottom
      for(let i=first;i<end;i++){
        const u=p[3*i]*tx+p[3*i+2]*tz
        uv[2*i]=u
        left=Math.min(left,u);right=Math.max(right,u)
      }
      for(let i=first;i<end;i++){
        if(uv[2*i]-left<.08)leftTop=Math.max(leftTop,p[3*i+1])
        if(right-uv[2*i]<.08)rightTop=Math.max(rightTop,p[3*i+1])
      }
      const width=right-left
      const cap=Math.min(leftTop,rightTop)
      const bays=Math.max(1,Math.round(width/(bayWidth[style]*(.944+.113*(seed%19)/18))))
      const doorBay=entry<0 ? 0 : Math.min(bays,1+Math.floor(bays*entry))
      door=Math.min(255,doorBay)
      let height=floor,datum=0
      if(style===GARAGE){
        if(!door)style=PLAIN
        height=Math.min(3.6,Math.max(2.2,cap))
      }else if(style===CHURCH || style===STATION){
        // Fit a full row within each raised clerestory and tower section.
        datum=bottom
        const span=cap-datum
        height=Math.max(4.5,span/Math.max(1,Math.round(span/(style===CHURCH?11:9.5))))
      }else if(style===HALL)height=Math.min(6.7,Math.max(3,cap))
      rows=Math.max(0,Math.min(127,Math.round((cap-datum)/Math.max(.5,height))))
      if(rows && (cap-datum)/rows<height)height=Math.max(.5,(cap-datum)/rows)
      if(width<(style===CHURCH?2.45:1.78) || top-bottom<1.8 || style===PLAIN || style===TANK || style===CANOPY)rows=0
      if(door && rows && width>3 && bottom<.15 && slope>.99 && style!==STATION && style!==GARAGE){
        const shift=left-uv[2*first]
        this.frontage(p[3*first]+shift*tx,p[3*first+2]+shift*tz,tx,tz,width,
          style,seed,retail,height,bays,rows,door,cap,top)
      }
      if(retail && rows)rows+=128
      const scale=bays/Math.max(.01,width)
      for(let i=first;i<end;i++){
        uv[2*i]=(uv[2*i]-left)*scale
        uv[2*i+1]=(p[3*i+1]-datum)/Math.max(.5,height)
      }
    }
    for(let i=first;i<end;i++){
      const j=4*i
      normal[3*i]=Math.round(127*nx)
      normal[3*i+1]=Math.round(127*ny)
      normal[3*i+2]=Math.round(127*nz)
      surface[j]=colour>>16;surface[j+1]=colour>>8;surface[j+2]=colour
      surface[j+3]=style
      detail[j]=salt;detail[j+1]=wall;detail[j+2]=door;detail[j+3]=rows
    }
  }
  // Profiles stay attached to the measured facade. Only entrance walls
  // get projecting stonework, gutters or a cap above the shop glazing.
  frontage(x,z,tx,tz,width,style,seed,retail,height,bays,rows,door,cap,top){
    const stone=cutStone[seed%cutStone.length],metal=shopTrim[seed%shopTrim.length]
    const historic=style===PERIOD || style===CIVIC
    const band=(u,v,y0,d0,y1,d1,colour)=>{
      this.trim.push(x+tx*u,z+tz*u,x+tx*v,z+tz*v,-tz,tx,y0,d0,y1,d1,colour)
    }
    const cornice=(y,depth,rise,colour)=>{
      band(0,width,y-rise,.007,y-rise,depth,0x73695c)
      band(0,width,y-rise,depth,y,depth,colour)
      band(0,width,y,depth,y+.022,.006,colour)
    }
    if(cap>2.8 && top-cap<.38){
      cornice(cap-.06,historic?.22:.115,historic?.16:.095,historic?stone:0x787777)
    }
    if(retail){
      const y=Math.min(3.42,height*.89),depth=seed%3===0?.52:.19
      const strips=Math.max(1,Math.ceil(width/6.5))
      for(let j=0;j<strips;j++){
        const u=width*j/strips+.035,v=width*(j+1)/strips-.035
        band(u,v,y-.13,depth,y,depth,metal)
        band(u,v,y,depth,y+depth*.45,.01,metal)
        band(u,v,y-.157,depth,y-.13,depth,0xe1caaa)
      }
    }else if(historic && rows>1)cornice(height+.05,.145,.105,stone)

    // At tram-window height, actual protruding sills provide parallax and
    // cast narrow shadows. Higher floors keep the mipmapped sill detail.
    if((style===PERIOD || style===HOUSE || style===FLATS) && bays<14){
      const bay=width/bays,level=retail?1:0
      const y=height*(level+(style===PERIOD?.235:style===HOUSE?.295:.307))
      const span=bay*(style===PERIOD?.298:style===HOUSE?.265:.35)
      for(let j=0;j<bays && level<rows;j++){
        if(!level && j+1===door)continue
        const u=bay*(j+.5)
        band(u-span,u+span,y-.074,.128,y,.128,stone)
        band(u-span,u+span,y,.128,y+.008,.008,0xe4ded0)
      }
    }
  }
  appendTrim(){
    if(!this.trim.length)return
    const n=this.trim.length/11,v=this.vertices+n*4
    const grow=(old,size,Type=old.constructor)=>{
      const a=new Type(size)
      a.set(old.subarray(0,size))
      return a
    }
    this.position=grow(this.position,3*v)
    this.foundationY=grow(this.foundationY,v)
    this.normal=grow(this.normal,3*v)
    this.uv=grow(this.uv,2*v)
    this.surface=grow(this.surface,4*v)
    this.detail=grow(this.detail,4*v)
    this.index=grow(this.index,this.indices+6*n,v>65535?Uint32Array:Uint16Array)
    const a=this.trim
    for(let i=0;i<a.length;i+=11){
      const x=a[i],z=a[i+1],u=a[i+2],w=a[i+3],nx=a[i+4],nz=a[i+5]
      const y0=a[i+6],d0=a[i+7],y1=a[i+8],d1=a[i+9],colour=a[i+10]
      const start=this.vertices
      this.point(x+d0*nx,y0,z+d0*nz)
      this.point(u+d0*nx,y0,w+d0*nz)
      this.point(u+d1*nx,y1,w+d1*nz)
      this.point(x+d1*nx,y1,z+d1*nz)
      this.fan(start)
      const scale=127/Math.hypot(y1-y0,d1-d0)
      for(let j=start;j<this.vertices;j++){
        this.foundationY[j]=this.trimBase[i/11]||0
        this.normal[j*3]=Math.round(nx*(y1-y0)*scale)
        this.normal[j*3+1]=Math.round((d0-d1)*scale)
        this.normal[j*3+2]=Math.round(nz*(y1-y0)*scale)
        this.surface[j*4]=colour>>16
        this.surface[j*4+1]=colour>>8
        this.surface[j*4+2]=colour
      }
    }
  }
  finish(group,mat){
    if(!this.indices)return group
    this.appendTrim()
    const geo=new T.BufferGeometry()
    const attrib=(name,buffer,n,normalized=false)=>geo.setAttribute(name,
      new T.BufferAttribute(buffer.subarray(0,n*this.vertices),n,normalized))
    attrib('position',this.position,3)
    attrib('foundationY',this.foundationY,1)
    attrib('normal',this.normal,3,true)
    attrib('uv',this.uv,2)
    attrib('surface',this.surface,4)
    attrib('detail',this.detail,4)
    geo.setIndex(new T.BufferAttribute(this.index.subarray(0,this.indices),1))
    group.add(new T.Mesh(geo,cityMaterial(mat)))
    return group
  }
}

export function hasCityTile(ix,iz){
  return data.tiles[ix+','+iz]!==undefined
}

// A caller replacing an individual landmark may suppress its survey shell.
// The optional predicate receives the horizontal bounds centre in world metres.
export function buildCityTile(ix,iz,mat,suppress){
  const group=tileGroup(ix,iz),encoded=data.tiles[ix+','+iz]
  if(!encoded)return group
  let compressed
  if(Uint8Array.fromBase64)compressed=Uint8Array.fromBase64(encoded)
  else{
    const binary=atob(encoded)
    compressed=new Uint8Array(binary.length)
    for(let i=0;i<binary.length;i++)compressed[i]=binary.charCodeAt(i)
  }
  const bytes=unzlibSync(compressed)
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const count=view.getUint32(0,true)
  const batch=new CityMesh(view.getUint32(4,true),view.getUint32(8,true))
  let offset=12
  const read=()=>{
    let n=bytes[offset++],value=n&127,shift=7
    while(n&128){
      n=bytes[offset++]
      value|=(n&127)<<shift
      shift+=7
    }
    return value
  }
  const rgb=()=>bytes[offset++]*65536+bytes[offset++]*256+bytes[offset++]
  for(let b=0;b<count;b++){
    const style=bytes[offset++],flags=bytes[offset++],floor=bytes[offset++]*.05,seed=bytes[offset++]
    const building=appearance(style,seed,floor,flags,flags&64 ? rgb() : 0,flags&128 ? rgb() : 0)
    const points=read(),faces=read(),base=offset,heights=base+4*points
    offset=heights+2*points
    let skip=false
    if(suppress){
      let xMin=Infinity,xMax=-Infinity,zMin=Infinity,zMax=-Infinity
      for(let j=base;j<heights;j+=4){
        const x=view.getInt16(j,true),z=view.getInt16(j+2,true)
        xMin=Math.min(xMin,x);xMax=Math.max(xMax,x)
        zMin=Math.min(zMin,z);zMax=Math.max(zMax,z)
      }
      const x=group.position.x+96+(xMin+xMax)*.01,z=group.position.z+96+(zMin+zMax)*.01
      skip=suppress({ix,iz,style,seed,x,z})
    }
    if(!skip)group.userData.buildings++
    const start=batch.vertices,details=batch.trim.length
    for(let f=0;f<faces;f++){
      const tag=read(),n=3+(tag>>4)
      const entry=tag&4 ? bytes[offset++]/255 : -1
      if(skip){
        for(let i=0;i<n;i++)read()
        if(tag&2)for(let i=read();i>0;i--)read()
        continue
      }
      const first=batch.vertices
      for(let i=0;i<n;i++){
        const id=read(),j=base+4*id
        batch.point(96+view.getInt16(j,true)*.02,view.getInt16(heights+2*id,true)*.02,96+view.getInt16(j+2,true)*.02)
      }
      if(tag&2){
        const size=read()
        for(let i=0;i<size;i++)batch.index[batch.indices++]=first+read()
      }else batch.fan(first)
      // 8 alone marks structure. With 4 it is a storefront.
      const bare=(tag&12)===8
      const face=bare ? (style===CANOPY ? frameSteel : passageConcrete) : building
      batch.face(first,face,tag&1,entry,(tag&12)===12)
    }
    batch.foundation(group,start,details)
  }
  return batch.finish(group,mat)
}

// Outside the municipal survey, keep the supplied OSM perimeter and height.
// Only simple, nearly rectangular houses get an estimated pitched roof.
export function buildFootprints(ix,iz,mat,buildings){
  const group=tileGroup(ix,iz)
  if(!buildings?.length)return group
  let n=0
  for(const [,coords] of buildings)n+=coords.length/2
  const batch=new CityMesh(n*5+buildings.length*6,n*9+buildings.length*6)
  for(const [height,coords] of buildings){
    const points=[]
    for(let i=0;i<coords.length;i+=2){
      const point=new T.Vector2(coords[i],coords[i+1])
      if(!points.length || !point.equals(points[points.length-1]))points.push(point)
    }
    if(points.length>1 && points[0].equals(points[points.length-1]))points.pop()
    if(points.length<3 || !(height>0))continue
    if(!T.ShapeUtils.isClockWise(points))points.reverse()
    const size=points.length,area=Math.abs(T.ShapeUtils.area(points))
    if(area<.1)continue
    group.userData.buildings++
    const {x,y:z}=points[0]
    const seed=(Math.imul(Math.round((ix*192+x)*37),269)+Math.round((iz*192+z)*89))&255
    let longest=0,length=0
    for(let i=0;i<size;i++){
      const d=points[i].distanceTo(points[(i+1)%size])
      if(d>length){length=d;longest=i}
    }
    const width=points[(longest+1)%size].distanceTo(points[(longest+2)%size])
    const pitched=size===4 && height>4.5 && height<18 && width>3 && width<18
      && Math.abs(area/(length*width)-1)<.12 && seed%7!==0
    const ridge=pitched ? Math.min(width*.34,height*.32,4.2) : 0
    const eave=height-ridge
    const style=height<3.6 ? GARAGE : area>900 && height<13 ? HALL
      : height>22 ? OFFICE : pitched ? (eave>10?PERIOD:HOUSE) : FLATS
    const building=appearance(style,seed,eave/Math.max(1,Math.round(eave/3.15)))
    const start=batch.vertices,details=batch.trim.length
    const add=(point,h)=>batch.point(point.x,h,point.y)
    const corners=points.slice(longest).concat(points.slice(0,longest))
    for(let i=0;i<size;i++){
      const a=corners[i],b=corners[(i+1)%size],first=batch.vertices
      add(a,0);add(b,0);add(b,eave)
      if(pitched && i%2)add(a.clone().lerp(b,.5),height)
      add(a,eave)
      batch.fan(first)
      batch.face(first,building,false,i===0 ? .5 : -1)
    }
    if(pitched){
      const [a,b,c,d]=corners
      const u=a.clone().lerp(d,.5),v=b.clone().lerp(c,.5)
      for(const [p,q,r,s] of [[a,b,v,u],[c,d,u,v]]){
        const first=batch.vertices
        add(p,eave);add(q,eave);add(r,height);add(s,height)
        batch.fan(first)
        batch.face(first,building,true)
      }
    }else{
      const first=batch.vertices
      for(const p of corners)add(p,eave)
      for(const tri of T.ShapeUtils.triangulateShape(corners,[])){
        // Quantized OSM outlines can retain collinear intermediate nodes.
        const [a,b,c]=tri.map(i=>corners[i])
        if(Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))<1e-8)continue
        for(const i of tri)batch.index[batch.indices++]=first+i
      }
      batch.face(first,building,true)
    }
    batch.foundation(group,start,details)
  }
  return batch.finish(group,mat)
}

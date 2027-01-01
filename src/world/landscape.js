import { suppressRegionalPlatformBuilding } from '../stations/regional/regional-platforms-data.js'
import { complete } from '../shared/steps.js'
import { hbfBuildingSteps, suppressHbfBuilding } from '../stations/hbf/hbf-building.js'
import { hbfSquareSteps, suppressHbfSquare } from '../stations/hbf/hbf-square.js'
import * as T from 'three'
import { dispose } from '../rendering/geometry.js'
import { buildCityTile, hasCityTile, buildFootprints } from './buildings/city.js'
import { regionalBuildings,forbachTownBuildings } from './buildings/region.js'
import { buildMarketFountain,fountainTile } from './market-fountain.js'
import { buildStreetScene } from './street-scene.js'
import { buildStationBuildings,hasStationBuildings,suppressStationBuilding,suppressCityStationBuilding } from '../stations/regional/depot-buildings.js'
import { buildForbachShed } from '../stations/regional/depot-buildings-forbach.js'
import { buildForbachChurch } from './buildings/forbach-town.js'
import { tramBuildingTile,suppressTramBuilding,suppressTramFootprint } from '../stations/station-clearance.js'
import { buildRoadTile, hasRoadTile } from './roads/roads.js'
import { hillsideBuildings } from './terrain/terrain-roofs.js'
import { detailRange } from './scenery-atlas.js'
import { buildTunnelEntrances,hasTunnelEntrances,suppressTunnelEntrance } from '../stations/tunnel/station-tunnel-entrances.js'
import { suppressTunnelFootprint } from './tunnels/line-tunnels-path.js'
import { suppressRiverFootprint } from './bridges/river-bridges-heilbronn.js'
import { buildKaiserplatz,kaiserplatzTile } from './kaiserplatz.js'

const size=192
// Tiles show within the viewing distance. Start building them this much earlier.
const tileLead=35

// City and regional station façades share the forest transition. The
// distant roof model in terrain.js stays underneath while the survey tile
// comes into view. Keep the opaque depth test, including on night windows.
const fades=new WeakMap()
function fadeBuildings(block,mat,items){
  block.traverse(mesh=>{
    // Three sorts by parent group before the mesh render order. Group 1
    // follows the sky and terrain in group 0. Keep mesh order below 980,
    // so both detailed and blended buildings still cast their shadows.
    if(mesh.isGroup)mesh.renderOrder=1
    const source=mesh.material
    if(!source?.isShaderMaterial)return
    let material=fades.get(source)
    if(!material){
      // The mesh belongs to the tile containing its centre. A factory or
      // station hall may project past that edge into a neighbouring square.
      const local=source===mat.main?'vP':'vLocal'
      const fade=/* glsl */ `
        uniform vec3 uTrain;
        uniform vec2 uRange;
        void main(){
          vec2 offset=clamp(${local}.xz,0.,${size}.)-${local}.xz;
          float distanceToTrain=length(vWorld.xz-uTrain.xz+offset);
          if(distanceToTrain>=uRange.y)discard;
          shadeBuilding();
          gl_FragColor.a*=1.-smoothstep(mix(uRange.x,uRange.y,.28),uRange.y,distanceToTrain);
        }
      `
      material=new T.ShaderMaterial({
        vertexShader:source.vertexShader,side:source.side,
        fragmentShader:source.fragmentShader.replace(/void\s+main\s*\(/,'void shadeBuilding(')+fade,
        // Blend over the terrain but keep depth writes and camera collision
        // for the original opaque mesh. Glass is drawn in a later pass.
        blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
        blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
        uniforms:{...source.uniforms,uTrain:mat.uniforms.uHead,uRange:detailRange(mat)}
      })
      fades.set(source,material)
      mat.shared.add(material)
    }
    items.push({mesh,source,material})
  })
}

// A few hillside buildings are already part of a survey.
function hillside(ix,iz,taken){
  return hillsideBuildings(ix,iz).filter(([,c])=>{
    const x=(c[0]+c[4])/2,z=(c[1]+c[5])/2
    return !taken.some(([u,v,r])=>Math.hypot(u-x,v-z)<r)
  })
}
const middle=([,c])=>{
  let x=0,z=0
  for(let i=0;i<c.length;i+=2){x+=c[i];z+=c[i+1]}
  return [2*x/c.length,2*z/c.length,8]
}

function* tileSteps(ix,iz,mat){
  const root=new T.Group()
  let finished=false
  try{
    yield* buildTile(root,ix,iz,mat)
    finished=true
    return root
  }finally{
    // Cancelling a tile must also unregister its roads and terrain edges.
    if(!finished)dispose(root,mat.shared)
  }
}

function* buildTile(root,ix,iz,mat){
  if(hasRoadTile(ix,iz))root.add(buildRoadTile(ix,iz,mat))
  yield
  const entrances=hasTunnelEntrances(ix,iz)
  if(entrances){
    root.add(buildTunnelEntrances(ix,iz,mat))
    yield
  }
  const hub=(ix===0||ix===1) && (iz===4||iz===5||iz===6)
  const suppress=o=>suppressCityStationBuilding(o)||suppressTunnelEntrance(o)||suppressTramBuilding(o)||suppressHbfBuilding(o)||suppressHbfSquare(o)||suppressRegionalPlatformBuilding(o)||
    (o.ix===0&&o.iz===5&&((o.style===12&&[116,180,100,23,34,122,99].includes(o.seed))||
      (o.style===9&&o.seed===61)))
  const taken=[]
  const replace=hub||ix===24&&iz===1||entrances||tramBuildingTile(ix,iz)
  const local=hasCityTile(ix,iz)?buildCityTile(ix,iz,mat,o=>{
    taken.push([o.x-ix*size,o.z-iz*size,8])
    return replace&&suppress(o)
  }):null
  yield
  if(ix===0 && iz===5){
    const building=yield* hbfBuildingSteps(mat)
    yield
    root.add(building,yield* hbfSquareSteps(mat))
    yield
    root.userData.update=sim=>building.userData.updateClock?.(sim)
  }
  const mapped=[...regionalBuildings(ix,iz),...forbachTownBuildings(ix,iz)]
  taken.push(...mapped.map(middle))
  const region=[...mapped,...hillside(ix,iz,taken)].filter(([height,coords])=>
    !suppressTramFootprint(ix,iz,height,coords)&&!suppressStationBuilding(ix,iz,height,coords)&&
    !suppressTunnelFootprint(ix,iz,coords)&&!suppressRiverFootprint(ix,iz,height,coords))
  const outside=region.length?buildFootprints(ix,iz,mat,region):null
  yield
  const station=hasStationBuildings(ix,iz)?buildStationBuildings(ix,iz,mat):null
  yield
  const forbach=ix===-16&&iz===186?buildForbachShed(mat):null
  const church=ix===-18&&iz===186?buildForbachChurch(mat):null
  const kaiserplatz=kaiserplatzTile(ix,iz)?buildKaiserplatz(mat):null
  if(station)root.add(station)
  if(forbach)root.add(forbach)
  if(church)root.add(church)
  if(kaiserplatz)root.add(kaiserplatz)
  for(const block of [local,outside]){
    if(!block)continue
    block.position.y=11.295
    root.add(block)
  }
  root.userData.city=local?.userData.buildings||0
  root.userData.region=region.length
  root.userData.blocks=[local,outside,station,forbach,church,kaiserplatz].filter(Boolean)
  const items=[]
  for(const block of root.userData.blocks)fadeBuildings(block,mat,items)
  root.userData.buildingItems=items
  root.userData.x=(ix+.5)*size
  root.userData.z=(iz+.5)*size
  if(fountainTile(ix,iz))root.add(buildMarketFountain(mat))
  root.userData.scene=buildStreetScene(ix,iz,mat)
  if(root.userData.scene)root.add(root.userData.scene)
}

// Only the outer belt needs the blend shader. Opaque city blocks in
// front of the camera benefit from the GPU's early depth test.
function setBuildingRange(tile,x,z,d,range){
  const u=tile.userData
  if(!u.buildingItems.length)return
  const dx=Math.abs(u.x-x)+size/2,dz=Math.abs(u.z-z)+size/2
  const limit=range.x+.28*(range.y-range.x)-2
  const mode=d>range.y+2?0:dx*dx+dz*dz<limit*limit?1:2
  if(u.range===mode)return
  u.range=mode
  for(const {mesh,source,material} of u.buildingItems){
    mesh.visible=mode>0
    mesh.material=mode===2?material:source
  }
}

// World tiles never turn with the vehicle. Load nearby geometry once and
// retain a fringe behind the camera so reversing does not cause a rebuild.
// A limit builds fewer tiles at once, regardless of how close they are.
export function streamLandscape(world,sim,limit=0){
  const {scene,streets,mat}=world,{track}=sim
  const {x,y,z,level=y}=track.frame(sim.s)
  const nearPortal=track.route.ramps.some(r=>Math.abs(r.mouth-sim.s)<180)
  const visible=level>2.65||nearPortal
  const radius=world.plan.distance
  const range=detailRange(mat,radius).value
  for(const [key,tile] of streets){
    const dx=Math.max(0,Math.abs(tile.userData.x-x)-size/2)
    const dz=Math.max(0,Math.abs(tile.userData.z-z)-size/2)
    const d=Math.hypot(dx,dz)
    if(d>radius+110||!visible){
      dispose(tile,mat.shared)
      streets.delete(key)
    }else{
      tile.visible=d<radius+35
      if(tile.visible){
        setBuildingRange(tile,x,z,d,range)
        tile.userData.update?.(sim)
        tile.userData.scene?.userData.update(x,z,world.plan,sim.time,sim.night)
      }
    }
  }
  if(!visible)return
  const missing=[],initial=!limit&&!streets.size&&level>=4.5
  const reach=initial||limit||!world.prep?radius:radius+tileLead
  for(let ix=Math.floor((x-reach)/size);ix<=Math.floor((x+reach)/size);ix++){
    for(let iz=Math.floor((z-reach)/size);iz<=Math.floor((z+reach)/size);iz++){
      const key=ix+','+iz
      if(streets.has(key))continue
      const d=Math.hypot(Math.max(0,Math.abs(x-(ix+.5)*size)-size/2),Math.max(0,Math.abs(z-(iz+.5)*size)-size/2))
      if(d<reach)missing.push({ix,iz,key,d})
    }
  }
  missing.sort((a,b)=>a.d-b.d)
  let budget=limit||2
  for(const {ix,iz,key,d} of missing){
    const due=d<radius&&(initial||!limit&&d<=145||budget-->0)
    const make=()=>tileSteps(ix,iz,mat)
    if(!due&&reach===radius)break
    const tile=reach===radius?complete(make()):world.prep.request('tile/'+key,due,make,{later:true})
    if(!tile)continue
    setBuildingRange(tile,x,z,d,range)
    streets.set(key,tile)
    scene.add(tile)
  }
}

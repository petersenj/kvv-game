import * as T from 'three'
import { createSquare, datum, followPaving, yaw } from './hbf-square-parts.js'
import { buildFronts } from './hbf-square-fronts.js'
import { buildTerrace } from './hbf-square-terrace.js'
import { buildStreet } from './hbf-square-street.js'
import { buildBikes } from './hbf-square-bikes.js'
import { buildGarden, buildGardenReliefs } from './hbf-square-garden.js'
import { buildSquareHotel } from './hbf-square-hotel.js'

// Skip only the LoD2 canopy bldg_DEBWL51140001j8p. The automatic supports
// run through the open bays. All other survey meshes stay in the scene.
export function suppressHbfSquare({ix,iz,style,x,z}){
  return ix===0 && iz===4 && style===12 && Math.abs(x-169.8)<.4 && Math.abs(z-927.09)<.4
}

// The small carvings and bicycles occupy the ends of the index buffers.
// Use the projected view size so zooming back in restores them. The 80 m
// margin includes the most distant row of bikes under the station canopy.
function limitDetails(mesh,distant,medium=mesh.geometry.index.count){
  const full=mesh.geometry.index.count
  mesh.onBeforeRender=(_,scene,camera,geometry)=>{
    const m=mesh.matrixWorld.elements,e=camera.matrixWorld.elements
    const d=camera.isOrthographicCamera?0:Math.hypot(e[12]-m[12],e[13]-m[13],e[14]-m[14])
    const scale=camera.projectionMatrix.elements[5]
    geometry.setDrawRange(0,d>80+104*scale?distant:d>89*scale?medium:full)
  }
}

// World-space group. The city tiles already contain the measured building
// shells (Stadt Karlsruhe, LoD2) and the OSM road and park surfaces.
export function* hbfSquareSteps(mat){
  const root=new T.Group(),plaza=new T.Group()
  root.name='Karlsruhe · Bahnhofplatz'
  plaza.name='Bahnhofplatz · Stadtgarten'
  plaza.position.set(...datum)
  plaza.rotation.y=yaw
  const ctx=createSquare()
  for(const part of [buildGarden,buildFronts,buildTerrace,buildStreet]){
    part(ctx)
    yield
  }
  const distant=buildBikes(ctx)
  const beforeReliefs=ctx.b.idx.length
  buildGardenReliefs(ctx)
  yield
  followPaving(ctx)
  yield
  limitDetails(yield* ctx.b.meshSteps(mat.main,plaza),distant.solid,beforeReliefs)
  yield
  yield* ctx.glass.meshSteps(mat.glazing,plaza)
  yield
  // Keep the solid geometry available to headless survey checks.
  if(typeof document!=='undefined'){
    ctx.detail.finish(mat,plaza)
    yield
    limitDetails(yield* ctx.art.finish(plaza,mat),distant.ink)
    yield
  }
  root.add(plaza,buildSquareHotel(mat))
  return root
}

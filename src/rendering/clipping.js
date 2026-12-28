import * as T from 'three'

// A shader that can discard a pixel has to run before the depth test, even
// for pixels hidden behind something else. Only the reflections on the floor
// and in the salon windows cut their picture off at a plane, so the shared
// materials leave it out and carry a twin with it for those two passes.
export function clippable(material){
  const {vertexShader,fragmentShader,uniforms,side,transparent,depthWrite,forceSinglePass}=material
  material.userData.clipped=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,side,transparent,
    depthWrite,forceSinglePass,defines:{...material.defines}})
  material.defines={...material.defines,UNCLIPPED:1}
  return material
}

export function renderClipped(renderer,scene,camera){
  const swapped=[]
  scene.traverseVisible(object=>{
    const clipped=object.material?.userData?.clipped
    if(!clipped)return
    swapped.push([object,object.material])
    object.material=clipped
  })
  try {
    renderer.render(scene,camera)
  } finally {
    for(const [object,material] of swapped)object.material=material
  }
}

// Compile the twins up front, for the render target that is currently set.
export function warmClipped(renderer,camera,materials){
  const geometry=new T.BufferGeometry()
  for(const {userData:{clipped}} of materials)renderer.compile(new T.Mesh(geometry,clipped),camera)
}

import * as T from 'three'

// The near cascade follows the eye and moving vehicles. The wider cascade
// contains the static city only. It can be reused as the floating origin moves.
function cascade(radius,size,depth) {
  const camera=new T.OrthographicCamera(-radius,radius,radius,-radius,.1,depth)
  const map=new T.WebGLRenderTarget(size,size,{
    depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType)
  })
  map.depthTexture.compareFunction=T.LessEqualCompare
  map.depthTexture.magFilter=map.depthTexture.minFilter=T.LinearFilter
  return {camera,map,cell:2*radius/size,transform:new T.Matrix4(),origin:new T.Vector3()}
}

export function createShadows(){
  const near=cascade(49,1536,198),far=cascade(188,1536,540)
  const depthMaterial=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
  const anchor=new T.Vector3(),axis=new T.Vector3(),basis=new T.Matrix4()
  const previous=new T.Vector3(Infinity,0,Infinity)
  let lastTile
  function draw(renderer,scene,camera,uniforms,target,staticOnly){
    const direction=uniforms.uSunDirection.value
    const {camera:sunCam,cell,map,origin,transform}=target
    camera.getWorldDirection(axis)
    axis.y=0
    anchor.copy(camera.position).addScaledVector(axis,staticOnly?0:12)
    sunCam.position.copy(anchor).addScaledVector(direction,sunCam.far*.5)
    sunCam.lookAt(anchor)
    // Align the projector to whole shadow texels in global space.
    anchor.sub(scene.position)
    for(let i=0;i<2;i++){
      axis.set(i===0?1:0,i===1?1:0,0).applyQuaternion(sunCam.quaternion)
      const shift=anchor.dot(axis)
      sunCam.position.addScaledVector(axis,Math.round(shift/cell)*cell-shift)
    }
    sunCam.updateMatrixWorld()
    transform.multiplyMatrices(sunCam.projectionMatrix,sunCam.matrixWorldInverse)
    origin.copy(scene.position)
    const hidden=[],cutouts=[]
    scene.traverseVisible(obj=>{
      if(obj.isSprite || obj.material?.transparent || obj.renderOrder>=980 ||
          obj.userData.wiperPhase!==undefined ||
          (staticOnly && obj.parent===scene && obj.userData.x===undefined && !obj.userData.marker)){
        hidden.push(obj)
        obj.visible=false
      }else if(obj.material?.userData.shadow){
        // Leaves bring a depth material of their own to keep their outline.
        cutouts.push([obj,obj.material])
        obj.material=obj.material.userData.shadow
      }
    })
    const old=scene.overrideMaterial
    scene.overrideMaterial=depthMaterial
    try {
      renderer.setRenderTarget(map)
      renderer.render(scene,sunCam)
    } finally {
      renderer.setRenderTarget(null)
      scene.overrideMaterial=old
      for(const obj of hidden)obj.visible=true
      for(const [obj,material] of cutouts)obj.material=material
    }
  }
  function shadows(renderer,scene,camera,uniforms,size){
    const high=size>=2048
    for(const target of [near,far]){
      if(target.map.width===size)continue
      target.map.setSize(size,size)
      target.cell=2*target.camera.right/size
      previous.x=Infinity
    }
    if(high){
      const tile=scene.children.find(o=>o.userData.x!==undefined)?.id
      if(tile!==lastTile || previous.distanceToSquared(scene.position)>26*26){
        draw(renderer,scene,camera,uniforms,far,true)
        previous.copy(scene.position)
        lastTile=tile
      }
      axis.subVectors(far.origin,scene.position)
      basis.makeTranslation(axis.x,axis.y,axis.z)
      uniforms.uFarTransform.value.multiplyMatrices(far.transform,basis)
      uniforms.uFarShadow.value=far.map.depthTexture
    }
    draw(renderer,scene,camera,uniforms,near,false)
    uniforms.uShadowTransform.value.copy(near.transform)
    uniforms.uShadowMap.value=near.map.depthTexture
    uniforms.uShadows.value=high?2:1
  }
  shadows.warm=(renderer,camera,scene)=>{
    const geometry=new T.BufferGeometry()
    renderer.compile(new T.Mesh(geometry,depthMaterial),camera)
    renderer.compile(new T.InstancedMesh(geometry,depthMaterial,1),camera)
    const cutouts=new Set()
    scene?.traverse(obj=>{if(obj.material?.userData?.shadow)cutouts.add(obj.material.userData.shadow)})
    for(const material of cutouts)renderer.compile(new T.Mesh(geometry,material),camera)
  }
  return shadows
}

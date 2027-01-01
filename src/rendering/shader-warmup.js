// Compile shaders in parallel and before they are visible. A program is
// otherwise released with the last station using it and compiled again at the
// next one, which stops the train for the better part of a second each time.
const limit=96
const flags=['side','transparent','alphaTest','blending','vertexColors','forceSinglePass']

export function programKey(object,material){
  return [material.type,object.type,!!object.isInstancedMesh,!!object.instanceColor,
    ...flags.map(k=>material[k]),!!material.map,!!object.geometry?.attributes.color,
    JSON.stringify(material.defines||{}),material.isShaderMaterial?material.vertexShader+material.fragmentShader:''].join('|')
}

export function createWarmup(renderer,shared,{maxWait=4000,now=()=>performance.now()}={}){
  const seen=new WeakSet(),kept=new Set(),pending=new Map()
  let hidden=[],output
  function materials(root,add){
    root.traverse(object=>{
      for(const material of [object.material].flat())if(material)add(object,material)
    })
  }
  function prepare(root,scene,camera,found){
    const alternates=root.userData.buildingItems||[]
    const compile=()=>{
      materials(root,(object,material)=>{
        found.add(material)
        if(kept.size>=limit||shared.has(material))return
        const key=programKey(object,material)
        if(kept.has(key))return
        // dispose() skips shared materials. One live example per program is
        // enough to keep it, and its shader source, in the renderer's cache.
        kept.add(key);shared.add(material)
      })
      renderer.compile(root,camera,scene)
    }
    compile()
    // City blocks swap between an opaque and a fading material on the way.
    if(alternates.length){
      const before=alternates.map(({mesh})=>mesh.material)
      for(const item of alternates)item.mesh.material=item.mesh.material===item.source?item.material:item.source
      compile()
      alternates.forEach((item,i)=>item.mesh.material=before[i])
    }
  }
  const ready=material=>{
    const {programs}=renderer.properties.get(material)
    return !programs||[...programs.values()].every(program=>program.isReady())
  }
  // Compile every new unit. Units arriving during a trip stay hidden until
  // their programs are ready. The first scene has to be complete at once.
  function update(units,scene,camera,target,initial){
    // Drawing straight to the canvas uses other variants of every program.
    const changed=output!==undefined&&output!==target
    output=target
    const fresh=changed?units:units.filter(unit=>!seen.has(unit))
    if(fresh.length){
      const previous=renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      for(const unit of fresh){
        const arrived=!seen.has(unit)
        seen.add(unit)
        const found=new Set()
        prepare(unit,scene,camera,found)
        if(!initial&&arrived)pending.set(unit,{found,until:now()+maxWait})
      }
      renderer.setRenderTarget(previous)
    }
    for(const [unit,{found,until}] of pending){
      for(const material of found)if(ready(material))found.delete(material)
      if(!found.size||now()>until||!unit.parent){pending.delete(unit);continue}
      if(unit.visible){hidden.push(unit);unit.visible=false}
    }
  }
  function restore(){
    for(const unit of hidden)unit.visible=true
    hidden=[]
  }
  function reset(){restore();pending.clear()}
  const busy=unit=>!seen.has(unit)||pending.has(unit)
  return {update,restore,reset,busy,get waiting(){return pending.size}}
}

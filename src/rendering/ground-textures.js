import * as T from 'three'
import gravel from '../textures/gravel_floor_02_2k.jpg'
import gravel4k from '../textures/gravel_floor_02.jpg'
import grass from '../textures/leafy_grass.jpg'
import concrete from '../textures/concrete_floor_01.jpg'
import rock from '../textures/rock_face_04.jpg'
import wall from '../textures/old_stone_wall_02.jpg'
import asphalt from '../textures/asphalt_02.jpg'

// Only the selected gravel LOD is downloaded in the web build. Keep the
// procedural layer available while loading and on a failed district link.
async function surface(url,limit){
  const image=new Image()
  image.src=url
  await image.decode()
  let source=image
  if(image.naturalWidth>limit){
    source=document.createElement('canvas')
    source.width=source.height=limit
    const ctx=source.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,0,0,limit,limit)
  }
  const map=new T.Texture(source)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

export function groundTextures(){
  let generation=0,loaded=0
  return async function update(mat,{textures,filtering}){
    const uniforms=mat.uniforms
    const request=++generation
    mat.filtering=filtering
    const layers={uGravel:textures===4096?gravel4k:gravel,uGrass:grass,uConcrete:concrete,uAsphalt:asphalt,uRock:rock,uWall:wall}
    const names=Object.keys(layers)
    if(textures!==loaded){
      const maps=textures?await Promise.allSettled(Object.values(layers).map(url=>surface(url,textures))):[]
      if(request!==generation||maps.some(result=>result.status==='rejected')){
        for(const result of maps)result.value?.dispose()
        if(request===generation)console.warn('Bodentexturen konnten nicht geladen werden.')
        return
      }
      names.forEach((name,i)=>{
        const slot=uniforms[name]
        slot.value?.dispose()
        slot.value=maps[i]?.value??null
      })
      loaded=textures
      uniforms.uPhoto.value=!!loaded
    }
    for(const map of [uniforms.uStone.value,...names.map(name=>uniforms[name].value),...mat.shared]){
      if(map?.isTexture&&map.anisotropy!==filtering&&map.generateMipmaps&&!map.isDataTexture){
        map.anisotropy=filtering
        map.needsUpdate=true
      }
    }
  }
}

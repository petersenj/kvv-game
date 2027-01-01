// Three draws opaque objects grouped by material and then by distance. From
// inside a vehicle, its walls and desk hide much of the world. Drawn first,
// they let the depth test skip the expensive shading of everything behind.
export const byDefault=(a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||
  a.material.id-b.material.id||a.z-b.z||a.id-b.id

export function vehicleFirst(group){
  const own=new Set()
  group.traverse(object=>own.add(object))
  return (a,b)=>own.has(b.object)-own.has(a.object)||byDefault(a,b)
}

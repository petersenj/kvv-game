import test from 'node:test'
import assert from 'node:assert/strict'
import survey from '../src/data/regional-platforms-data.json' with {type:'json'}

function onPlatform([x,z],outline){
  let inside=false
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[i],[c,d]=outline[j]
    const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2||1)))
    if(Math.hypot(x-a-t*(c-a),z-b-t*(d-b))<.02)return true
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}

test('every shelter, bench and lamp stands on its platform',()=>{
  let count=0
  for(const [id,{platforms}] of Object.entries(survey.stops))for(const p of platforms){
    for(const [kind,x,z] of p.fixtures||[]){
      assert(onPlatform([x,z],p.outline),`${id} ${p.osm}: ${kind} at ${x}, ${z}`)
      count++
    }
  }
  assert(count>2000,`${count}`)
})

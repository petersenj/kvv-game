import test from 'node:test'
import assert from 'node:assert/strict'
import { woodlandMask } from '../src/terrain-woods.js'
import { Track,route } from '../src/simulation.js'
import { lines } from '../src/network.js'

// Sample the same texel centres and linear interpolation as the shader.
function sample(field,x,z){
  const {uWoodsMask,uWoodsOrigin,uWoodsSize}=field.uniforms
  const {data,width}=uWoodsMask.value.image
  const scale=width/uWoodsSize.value
  const u=(x-uWoodsOrigin.value.x)*scale-.5,v=(z-uWoodsOrigin.value.y)*scale-.5
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
  function channel(c){
    const p=(j*width+i)*2+c,q=p+2*width
    return ((1-b)*((1-a)*data[p]+a*data[p+2])+b*((1-a)*data[q]+a*data[q+2]))/255
  }
  return [channel(0),channel(1)]
}

test('The Rappenwört woodland leaves the approaching track and road open and retains both forest edges',()=>{
  const field=woodlandMask()
  field.update(-6600,347)
  let left=0,right=0
  for(let s=0;s<610;s+=2){
    const x=-6599.92-.95446*s,z=346.79+.29833*s
    const at=v=>sample(field,x-.29833*v,z-.95446*v)
    const [range,cover]=at(0)
    assert(range<.07&&cover<.24,'rail at '+s)
    assert(at(5.5)[0]<.09,'adjacent street at '+s)
    if(at(-30)[1]>.6)left++
    if(at(30)[1]>.6)right++
  }
  assert(left>245&&right>245,[left,right].join(' / '))
  field.dispose()
})

test('Coverage is stable across a window shift, a journey elsewhere and a reversal',()=>{
  const field=woodlandMask(),texture=field.uniforms.uWoodsMask.value
  const values=()=>{
    const result=[]
    for(let i=0;i<420;i++)result.push(...sample(field,-6260-i*1.98,299+i*.39))
    return result
  }
  field.update(-6623,350)
  const before=values(),version=texture.version
  field.update(-6622,344)
  assert.equal(texture.version,version)
  field.update(-6800,450)
  assert.equal(texture.version,version+1)
  assert(values().every((n,i)=>Math.abs(n-before[i])<1e-10))
  for(const [x,z] of [[85,1120],[-3400,38500],[35000,-27000],[13450,-19520],[60700,-15230]])field.update(x,z)
  field.update(-6623,350)
  assert.deepEqual(values(),before)
  let disposals=0
  texture.addEventListener('dispose',()=>disposals++)
  field.dispose()
  assert.equal(disposals,1)
})

test('Tramway gaps in the secondary rail graph and high forest curves both follow the service axis',()=>{
  const field=woodlandMask()
  for(const [n,a,b] of [['1',11720,12150],['4',6310,6600],['S8',54100,57300]]){
    const track=new Track(route(lines.findIndex(l=>l.id===n),false))
    for(let s=a;s<=b;s+=5){
      const {x,z}=track.frame(s)
      field.update(x,z)
      const [range,cover]=sample(field,x,z)
      assert(range<.075&&cover<.24,'route '+n+' at '+s+' m')
    }
  }
  field.dispose()
})

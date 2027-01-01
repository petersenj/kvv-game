import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch} from '../src/rendering/geometry.js'
import {plazaFlag} from '../src/stations/hbf/plaza-flag.js'
import {localZ} from '../src/stations/hbf/plaza-survey.js'

test('The forecourt rainbow flag stays attached and clear of the tracks as the fabric folds',()=>{
  const root=new T.Group(),fixtures=new Batch(),material=new T.MeshBasicMaterial()
  const wave=plazaFlag(root,fixtures,material)
  assert.equal(root.children.length,1)
  const [flag]=root.children
  assert.ok(fixtures.p.length>0)
  assert.equal(flag.material,material)
  const geometry=flag.geometry,{position:p,tone}=geometry.attributes
  assert.ok(geometry.index.count/3<=300)
  const point=i=>new T.Vector3().fromBufferAttribute(p,i)
  const stride=p.count/6
  const hues=Array.from({length:6},(_,j)=>new T.Color().fromBufferAttribute(tone,j*stride).getHSL({}).h*360)
  for(const [j,hue] of [360,27,51,145,219,285].entries())assert.ok(Math.abs(hues[j]-hue)<8)
  const hoist=Array.from({length:6},(_,j)=>point(j*stride))
  const fly=point(stride-2)
  const version=p.version
  wave(.001)
  assert.equal(p.version,version)
  wave(.48)
  assert.ok(point(stride-2).distanceTo(fly)>.1)
  for(const time of [0,.38,1.71,4.7,151.8]){
    wave(time)
    for(let j=0;j<6;j++){
      assert.ok(point(j*stride).equals(hoist[j]))
      for(let i=0;i<stride;i++){
        const k=j*stride+i,v=point(k)
        assert.ok(geometry.boundingSphere.containsPoint(v))
        if(j&&!(i%2))assert.deepEqual(v,point(k-stride+1))
        if(i>1)assert.ok(Math.abs(v.distanceTo(point(k-2))-3.45/(stride/2-1))<.0001)
        const {x,z}=flag.localToWorld(v)
        assert.ok(z-localZ(21,x)>4)
      }
    }
  }
})

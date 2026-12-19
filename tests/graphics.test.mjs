import test from 'node:test'
import assert from 'node:assert/strict'
import {graphicsSettings,presets,renderPlan} from '../src/rendering/graphics.js'

const gpu={edge:8192,samples:4,filtering:16,mobile:false}
const size=p=>[p.width,p.height,p.sceneWidth,p.sceneHeight]
test('Die Profile begrenzen die Pixelzahl unabhängig von der Ausrichtung',()=>{
  const results=presets.map(p=>renderPlan(p,1600,900,2,gpu))
  assert.deepEqual(results.map(p=>p.width),[1920,2560,3200,3840,3840])
  assert.deepEqual(size(results[4]),[3840,2160,4800,2700])
  assert.deepEqual(size(renderPlan(presets[4],900,1600,1,gpu)),[2160,3840,2700,4800])
  assert.deepEqual(size(renderPlan(presets[2],1200,680,.5,gpu)),[600,340,600,340])
  assert.equal(results[3].lighting,1)
  assert.equal(results[3].shadows,3072)
  assert.equal(results[3].reflections,2)
})

test('Gespeicherte Einzelwerte werden geprüft und ergänzen das Standardprofil',()=>{
  assert.deepEqual(graphicsSettings(null),graphicsSettings(presets[2]))
  const settings=graphicsSettings({resolution:2700,shadows:-2,samples:'4',filtering:64,vegetation:0,other:7},presets[1])
  assert.deepEqual(settings,{...graphicsSettings(presets[1]),resolution:2700,vegetation:0})
})

test('Die Speichergrenzen gelten auch bei freien Einstellungen',()=>{
  const small={edge:2048,samples:2,filtering:4,mobile:true}
  const choice={...presets[4],samples:4}
  for(const [w,h] of [[360,800],[1024,1024],[3200,1440],[1440,3200]]){
    const p=renderPlan(choice,w,h,3,small)
    assert(Math.max(p.width,p.height,p.sceneWidth,p.sceneHeight)<=2048)
    assert(Math.abs(p.sceneWidth-p.sceneHeight*w/h)<2)
    assert.equal(p.filtering,4)
    assert.equal(p.shadows,2048)
    assert.equal(p.textures,2048)
    assert(p.samples<=2&&p.samples*p.sceneWidth*p.sceneHeight<=4608000)
  }
  assert.equal(renderPlan(choice,1920,1080,1,gpu).samples,0)
})

import { S } from '../../rendering/geometry.js'

export function lampBulb(b,point,r,color,core){
  const slice=(a,c,radius,tone,material=S.steel)=>b.bar(point(a),point(c),radius,tone,material,16)
  slice(.021,.035,r+.011,0x5c6972)
  slice(.035,.047,r+.003,0xaab3b5)
  slice(.047,.051,r,0x172129,S.rubber)
  slice(.051,.055,r*.85,color,S.light)
  slice(.055,.058,r*.66,core,S.light)
}

// Combined lamp of the ET 2010 and NET 2012: a red ring for the tail and brake
// light around a clear indicator. Both ends carry it. The ring only shines at the
// rear. train-lamps.js lights the layers left free between the ring and centre.
export const comboDepth={ring:.055,centre:.064}
export const comboCentre=.56
export function comboLamp(b,point,r,tail){
  const slice=(a,c,radius,tone,material=S.steel)=>b.bar(point(a),point(c),radius,tone,material,20)
  slice(.012,.035,r+.008,0x5c6972)
  slice(.035,.05,r,0x172129,S.rubber)
  slice(.05,comboDepth.ring,r*.97,tail?0x9c1812:0x641c1c,tail?S.light:S.paint)
  slice(comboDepth.ring,.0605,r*.63,0x241012,S.rubber)
  slice(.0605,comboDepth.centre,r*comboCentre,0xc3c9cc)
}

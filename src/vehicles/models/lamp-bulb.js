import { S } from '../../rendering/geometry.js'

export function lampBulb(b,point,r,color,core){
  const slice=(a,c,radius,tone,material=S.steel)=>b.bar(point(a),point(c),radius,tone,material,16)
  slice(.021,.035,r+.011,0x5c6972)
  slice(.035,.047,r+.003,0xaab3b5)
  slice(.047,.051,r,0x172129,S.rubber)
  slice(.051,.055,r*.85,color,S.light)
  slice(.055,.058,r*.66,core,S.light)
}

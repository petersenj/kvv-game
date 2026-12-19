import { Group } from 'three'
import { Batch } from '../../rendering/geometry.js'
import { lining,installations } from './line-tunnels-lining.js'
import { portal } from './line-tunnels-portals.js'
import { slopes } from './line-tunnels-slopes.js'
import { tunnelGrade } from './line-tunnels-grade.js'

export function lineTunnelModel(tube,mat){
  const root=new Group(),b=new Batch(),[start]=tube.frames
  root.name=tube.name||tube.underpass
  const grade=tunnelGrade(tube),base=grade(0)
  root.position.set(start.x,11.5+base,start.z)
  const point=(f,x,y)=>[f.x-start.x+x*f.c,y+grade(f.s,x)-base,f.z-start.z+x*f.b]
  lining(tube,mat,root,point)
  installations(tube,b,point)
  b.mesh(mat.main,root)
  const ends=[portal(root,tube,false,mat),portal(root,tube,true,mat)]
  slopes(root,tube,mat,point,ends)
  return root
}

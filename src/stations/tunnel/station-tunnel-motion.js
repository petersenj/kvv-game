import * as T from 'three'
import { Batch,S } from '../../rendering/geometry.js'
import { floor } from './station-tunnel-plan.js'

// Use the same offset at the platform and at the upper landing.
export const liftPhase=osm=>((osm%577)*.61803399)%1

// Two poses describe a complete stroke. Each escalator is periodic over one
// tread, with a step emerging at the foot and one vanishing at the landing.
// Each lift runs between the platform and the upper hall. One GPU draw call
// animates the whole station without uploading new vertex buffers each frame.
export function stationMotion(frame){
  const first=new Batch(),next=new Batch(),rates=[]
  function stairs(pt,start,width,run,height,up,baseOffset=0){
    const count=Math.ceil(height/.184),step=run/count,rise=height/count
    const drift=pt(0,0,run)[0]-pt(0,0,0)[0]
    const rate=(up?.5:-.5)*count/Math.hypot(run,height,drift)
    const clip=q=>Math.min(count,Math.max(0,q))
    function pose(b,i){
      const a=step*clip(i),c=step*clip(i+1)
      const low=floor+baseOffset+rise*clip(i),high=floor+baseOffset+rise*clip(i+1)
      const ll=pt(start,low,a),lr=pt(start+width,low,a)
      const ul=pt(start,high,a),ur=pt(start+width,high,a)
      b.quad(ll,lr,ur,ul,0x414956,S.steel)
      b.quad(ul,ur,pt(start+width,high,c),pt(start,high,c),0xadb2b4,S.steel)
      // The bright leading lip stops at the comb plate on the last step.
      const q=a+(c-a)*.105
      b.quad(ul,ur,pt(start+width,high+.003,q),pt(start,high+.003,q),0xcfd4d5)
    }
    for(let i=-1;i<count;i++){
      pose(first,i)
      pose(next,i+1)
    }
    while(rates.length<first.p.length/3)rates.push(rate)
  }
  function lift(x,z,sign,roof,phase,transform,baseOffset=0){
    const height=2.344,travel=roof-floor-baseOffset-height-.335
    const rim=0xc4c9c7,metal=0xa7adb0,guide=0x46525b
    function pose(b,y){
      const start=b.p.length
      const skin=transform?S.window:S.glass
      const base=floor+baseOffset+y+.119
      const top=base+height
      const door=z+sign*.831,rear=z-sign*.847
      b.box(x,base-.06,z,1.854,.12,1.891,metal,S.steel)
      b.box(x,base+.006,z,1.773,.019,1.719,0x645f5a)
      b.box(x,top-.084,z,1.826,.164,1.884,rim,S.steel)
      b.box(x,top-.17,z,1.621,.024,1.756,0xfffcf0,S.light)
      b.box(x,base+height*.5,rear,1.652,height,.083,metal,S.steel)
      b.box(x,base+1.434,rear+sign*.05,1.36,1.213,.021,0x566976,skin)
      for(const s of [-1,1]){
        const u=x+s*.849
        b.box(u,base+height*.5,door,.138,height,.138,rim,S.steel)
        b.box(u,base+height*.5,rear,.138,height,.138,rim,S.steel)
        b.box(u,base+.359,z,.056,.718,1.66,metal,S.steel)
        b.box(u,base+1.433,z,.031,1.408,1.616,0x466775,skin)
        b.box(u,base+.828,z,.063,.078,1.727,guide,S.steel)
        b.box(x+s*.659,base+height*.5,door,.33,height,.123,metal,S.steel)
        b.box(x+s*.272,base+height*.5,door,.527,height,.068,0x57616a,S.steel)
        b.box(x+s*.272,base+1.35,door+sign*.045,.443,1.716,.029,0x233640,skin)
        b.box(x+s*.448,(roof+top)*.5,z,.026,roof-top,.026,guide,S.steel)
      }
      if(transform)transform(b.p,start)
    }
    pose(first,0)
    pose(next,travel)
    // Values >= 2 encode a lift cycle and a fixed per-shaft phase.
    while(rates.length<first.p.length/3)rates.push(2+phase)
  }
  function finish(mat,root){
    if(!rates.length)return
    frame?.bend(first.p,()=>0)
    frame?.bend(next.p,()=>0)
    const motion=new Float32Array(4*rates.length)
    const origin=new Float32Array(first.p)
    for(let i=0;i<rates.length;i++){
      for(let j=0;j<3;j++){
        const k=3*i+j
        motion[4*i+j]=next.p[k]-first.p[k]
        // Mid-travel all step faces have a finite area, giving stable
        // normals even where they meet the stationary comb plates.
        first.p[k]+=.5*motion[4*i+j]
      }
      motion[4*i+3]=rates[i]
    }
    const {geometry}=first.mesh(mat.tunnelMotion||mat.main,root)
    if(mat.tunnelMotion){
      geometry.attributes.position.array.set(origin)
      geometry.setAttribute('motion',new T.BufferAttribute(motion,4))
      geometry.computeBoundingBox()
      // Include both poses in the culling volume, even the upper landing.
      geometry.boundingBox.expandByVector(new T.Vector3(.5,8,.5))
      geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere())
    }
  }
  return {stairs,lift,finish}
}

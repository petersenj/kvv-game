import { S } from '../../rendering/geometry.js'

// A path stays nearly level across a slope, so its lower edge can stand
// clear of the ground. Close the gap with a grass bank where the land is
// within reach. Beside a wall or a steep cutting only close the edge.
// Bridges, portals and stairs set their own heights.
const slope=1.15,reach=2,step=.25,near=.1,ease=.5
export function pathBanks(ctx,points,r,at){
  for(const side of [-1,1]){
    const rows=points.map(p=>{
      const edge=at(p,side*r,.018)
      const land=d=>-ctx.drop(edge[0]+side*p.nx*d,edge[2]+side*p.nz*d)
      const gap=edge[1]-land(0)
      if(p.fixedDrop||gap>=2.5)return null
      let d=near
      while(d<reach&&edge[1]-d*slope>land(d))d+=step
      return {p,edge,land,gap,open:d>=reach,d:d<reach?d:near}
    })
    // Widen the bank gradually instead of stepping out from one row to the next.
    const limit=(row,next)=>{if(row&&next)row.d=Math.min(row.d,next.d+ease)}
    for(let i=1;i<rows.length;i++)limit(rows[i],rows[i-1])
    for(let i=rows.length-2;i>=0;i--)limit(rows[i],rows[i+1])
    for(const row of rows)if(row){
      const {p,edge,land,open,d}=row
      const foot=open?Math.max(land(d),edge[1]-.9):land(d)
      row.foot=[edge[0]+side*p.nx*d,Math.min(edge[1]-.02,foot-.05),edge[2]+side*p.nz*d]
    }
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],c=rows[i]
      if(!a||!c||Math.max(a.gap,c.gap)<=.06)continue
      const q=[a.edge,a.foot,c.foot,c.edge]
      ctx.b.quad(...(side>0?q:q.reverse()),0x92a05e,S.lawn)
    }
  }
}

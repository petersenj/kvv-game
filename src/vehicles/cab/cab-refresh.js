// Redrawing a display and sending it to the graphics chip costs time in a
// single frame. Only redraw what looks different, a few times per second, and
// never two displays in the same frame. Real time counts here, so a faster
// simulation does not redraw more often.
const urgentGap=100

// Shortest time in ms between two pictures of the driver display (speed and
// distance), the route and the vehicle status: 8, 4 and 1 per second. A slow
// device stretches them, but never beyond the second value.
export const displayIntervals=[[125,500],[250,1000],[1000,2000]]

// Dynamic resolution also reduces the refresh rate on a slow device.
export const slowdown=scale=>scale>=1?1:scale>.6?2:4

// Each display names its shortest and longest interval in ms. A new view has the text of
// everything visible and, in urgent, the part that should not wait.
export function createRefresh(intervals){
  const shown=intervals.map(()=>({key:null,urgent:null,at:-Infinity}))
  // Returns the indices of the displays to draw in this frame.
  return (views,now,scale=1,all=false)=>{
    const factor=slowdown(scale)
    let pick=-1,best=0
    const keys=views.map(view=>JSON.stringify(view))
    for(let i=0;i<views.length;i++){
      if(all||keys[i]===shown[i].key)continue
      const age=now-shown[i].at,interval=Math.min(intervals[i][0]*factor,intervals[i][1])
      const urgent=views[i].urgent!==shown[i].urgent
      if(age<(urgent?urgentGap:interval))continue
      // The display that is most overdue goes first, so that none starves.
      const wait=age/(urgent?urgentGap:interval)
      if(wait>best){best=wait;pick=i}
    }
    const due=all?views.map((_,i)=>i):pick<0?[]:[pick]
    for(const i of due)shown[i]={key:keys[i],urgent:views[i].urgent,at:now}
    return due
  }
}

// The canvas and the 3D scene have separate budgets. Only the final lens
// pass runs at display resolution when supersampling is enabled.
export const options={
  adaptive:[[0,'Aus'],[1,'An']],
  resolution:[[720,'Bis 720p'],[1080,'Bis 1080p'],[1440,'Bis 1440p'],[0,'Nativ'],[2160,'4K'],[2700,'4K + Supersampling']],
  samples:[[0,'Aus'],[2,'2× MSAA'],[4,'4× MSAA']],
  textures:[[0,'Einfach'],[1024,'1K'],[2048,'2K'],[4096,'4K']],
  filtering:[[1,'Linear'],[4,'4×'],[8,'8×'],[16,'16×']],
  shadows:[[0,'Aus'],[1024,'1K'],[2048,'2K'],[3072,'3K']],
  reflections:[[0,'Aus'],[1,'Boden'],[2,'Boden und Glas']],
  distance:[[295,'280 m'],[365,'350 m'],[445,'430 m'],[545,'530 m']],
  vegetation:[[0,'Statisch'],[1,'Wind']],
  lighting:[[0,'Einfach'],[1,'Umgebungslicht']],
  scenery:[[0,'Einfach'],[1,'Belebt']]
}

export const presets=[
  {name:'Sparsam',adaptive:1,resolution:1080,samples:0,textures:0,filtering:1,shadows:0,reflections:0,distance:295,vegetation:0,lighting:0,scenery:0},
  {name:'Normal',adaptive:1,resolution:1440,samples:2,textures:1024,filtering:4,shadows:1024,reflections:1,distance:365,vegetation:0,lighting:1,scenery:0},
  {name:'Hoch',adaptive:1,resolution:0,samples:4,textures:2048,filtering:8,shadows:2048,reflections:2,distance:445,vegetation:1,lighting:1,scenery:1},
  {name:'Ultra',adaptive:1,resolution:2160,samples:2,textures:4096,filtering:16,shadows:3072,reflections:2,distance:545,vegetation:1,lighting:1,scenery:1},
  {name:'Kino',adaptive:1,resolution:2700,samples:0,textures:4096,filtering:16,shadows:3072,reflections:2,distance:545,vegetation:1,lighting:1,scenery:1}
]

const mobilePresets=[{...presets[0],resolution:720},...presets.slice(1)]
export const graphicsPresets=mobile=>mobile?mobilePresets:presets

export function graphicsSettings(data,base=presets[2]){
  // Settings saved before this option existed keep to their profile.
  if(data&&data.scenery===undefined&&data.textures!==undefined)data={...data,scenery:data.textures>=2048?1:0}
  return Object.fromEntries(Object.entries(options).map(([key,list])=>
    [key,list.some(([v])=>v===data?.[key])?data[key]:base[key]]))
}

const key='kvv.graphics.v1'
export function savedGraphics(){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null/* File URLs may block storage. */}
}
export function readGraphics(mobile,memory=globalThis.navigator?.deviceMemory){
  const data=savedGraphics()
  // deviceMemory is an approximate bucket. Keep the usual touch default
  // if the browser does not report it, and prefer any saved options.
  const base=mobile&&memory>0&&memory<=4?mobilePresets[0]:presets[mobile?1:2]
  return graphicsSettings(data,base)
}
export function saveGraphics(settings,automatic=false){
  try{localStorage.setItem(key,JSON.stringify(automatic?{...settings,auto:true}:settings))}catch{/* Session only. */}
}

export function renderPlan(settings,w,h,dpr,limits,dynamic=1){
  const {edge,mobile}=limits
  const {resolution}=settings
  const size=Math.max(1,w*h)
  const pixels=mobile?3686400:8294400
  const target=resolution>=2160?Math.sqrt(pixels/size):Math.min(dpr,
    Math.sqrt((resolution?resolution**2*16/9:pixels)/size))
  const full=Math.min(target,edge/Math.max(w,h))
  const fullWidth=Math.max(1,Math.round(w*full)),fullHeight=Math.max(1,Math.round(h*full))
  const fullScale=resolution===2700?Math.min(1.25,edge/Math.max(fullWidth,fullHeight)):1
  // The dynamic resolution never takes the shorter side below 480 pixels.
  const reduced=Math.min(1,Math.max(dynamic,480/(full*Math.min(w,h))))
  const ratio=full*reduced
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio))
  const scale=resolution===2700?Math.min(1.25,edge/Math.max(width,height)):1
  const sceneWidth=Math.round(width*scale),sceneHeight=Math.round(height*scale)
  // Limit multisample colour + depth storage independently of post effects.
  // Lowering the dynamic resolution must not switch on more samples.
  const area=Math.round(fullWidth*fullScale)*Math.round(fullHeight*fullScale)
  const budget=mobile?4608000:16777216
  const samples=[4,2,0].find(n=>n<=Math.min(settings.samples,limits.samples)&&n*area<=budget)
  return {...settings,dynamic:reduced,width,height,sceneWidth,sceneHeight,samples,
    shadows:Math.min(settings.shadows,edge,mobile?2048:3072),
    textures:Math.min(settings.textures,edge,mobile?2048:4096),
    filtering:Math.min(settings.filtering,limits.filtering)}
}

// Choose the resolution from the time between displayed frames. This also
// works where the browser does not expose GPU timers. Between the two limits
// the picture stays as it is, so a 50 or 60 Hz display settles.
export const scales=[1,.85,.7,.6,.5]
const slow=25,fast=18.5
export function createPacer(){
  let step=0,settle=1,frames=[],total=0,clock=0,raiseAt=0,raised=-Infinity,wait=10000,before=0
  function clear(){frames=[];total=0}
  function reset(){step=0;settle=1;before=0;raiseAt=0;raised=-Infinity;wait=10000;clear()}
  // Returns 'scale' after a change and 'floor' if the lowest step is too slow.
  function sample(ms){
    // Tab changes and loading pauses say nothing about the graphics chip.
    if(!(ms>0)||ms>1000){clear();return null}
    clock+=ms;total+=ms;frames.push(ms)
    if(total<1000||frames.length<8)return null
    // Frames can arrive in bursts, which rules out the median. Drop the
    // slowest tenth instead, so that loading a station does not count.
    const smooth=frames.sort((a,b)=>a-b).slice(0,Math.max(1,Math.floor(frames.length*.9)))
    const average=smooth.reduce((sum,v)=>sum+v,0)/smooth.length
    clear()
    // The window after a change still contains reallocated buffers.
    if(settle>0){settle--;return null}
    const last=scales.length-1
    if(average>slow){
      if(step===last){
        // No gain from a quarter of the pixels: the processor or a 30 Hz
        // display is the limit. Return to the sharp picture for a while.
        if(before&&average>before*.93){
          step=0;before=0;settle=1;raiseAt=clock+120000
          return 'scale'
        }
        return average>34?'floor':null
      }
      if(clock<raiseAt&&step===0&&!before)return null
      if(clock-raised<8000){wait=Math.min(160000,wait*2)}
      if(!before)before=average
      raiseAt=clock+wait
      const wanted=scales[step]*Math.sqrt(slow*.85/average)
      let next=step+1
      while(next<last&&scales[next]>wanted&&next<step+2)next++
      step=next;settle=1
      return 'scale'
    }
    if(average<fast&&step>0&&clock>=raiseAt){
      step--;raised=clock;raiseAt=clock+wait;settle=1
      if(step===0)before=0
      return 'scale'
    }
    return null
  }
  return {sample,reset,clear,get scale(){return scales[step]}}
}

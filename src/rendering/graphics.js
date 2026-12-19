// The canvas and the 3D scene have separate budgets. Only the final lens
// pass runs at display resolution when supersampling is enabled.
export const options={
  resolution:[[720,'Bis 720p'],[1080,'Bis 1080p'],[1440,'Bis 1440p'],[0,'Nativ'],[2160,'4K'],[2700,'4K + Supersampling']],
  samples:[[0,'Aus'],[2,'2× MSAA'],[4,'4× MSAA']],
  textures:[[0,'Einfach'],[1024,'1K'],[2048,'2K'],[4096,'4K']],
  filtering:[[1,'Linear'],[4,'4×'],[8,'8×'],[16,'16×']],
  shadows:[[0,'Aus'],[1024,'1K'],[2048,'2K'],[3072,'3K']],
  reflections:[[0,'Aus'],[1,'Boden'],[2,'Boden und Glas']],
  distance:[[295,'280 m'],[365,'350 m'],[445,'430 m'],[545,'530 m']],
  vegetation:[[0,'Statisch'],[1,'Wind']],
  lighting:[[0,'Einfach'],[1,'Umgebungslicht']]
}

export const presets=[
  {name:'Sparsam',resolution:1080,samples:0,textures:0,filtering:1,shadows:0,reflections:0,distance:295,vegetation:0,lighting:0},
  {name:'Normal',resolution:1440,samples:2,textures:1024,filtering:4,shadows:1024,reflections:1,distance:365,vegetation:0,lighting:1},
  {name:'Hoch',resolution:0,samples:4,textures:2048,filtering:8,shadows:2048,reflections:2,distance:445,vegetation:1,lighting:1},
  {name:'Ultra',resolution:2160,samples:2,textures:4096,filtering:16,shadows:3072,reflections:2,distance:545,vegetation:1,lighting:1},
  {name:'Kino',resolution:2700,samples:0,textures:4096,filtering:16,shadows:3072,reflections:2,distance:545,vegetation:1,lighting:1}
]

const mobilePresets=[{...presets[0],resolution:720},...presets.slice(1)]
export const graphicsPresets=mobile=>mobile?mobilePresets:presets

export function graphicsSettings(data,base=presets[2]){
  return Object.fromEntries(Object.entries(options).map(([key,list])=>
    [key,list.some(([v])=>v===data?.[key])?data[key]:base[key]]))
}

const key='kvv.graphics.v1'
export function readGraphics(mobile,memory=globalThis.navigator?.deviceMemory){
  let data
  try{data=JSON.parse(localStorage.getItem(key))}catch{/* File URLs may block storage. */}
  // deviceMemory is an approximate bucket. Keep the usual touch default
  // if the browser does not report it, and prefer any saved options.
  const base=mobile&&memory>0&&memory<=4?mobilePresets[0]:presets[mobile?1:2]
  return graphicsSettings(data,base)
}
export function saveGraphics(settings){
  try{localStorage.setItem(key,JSON.stringify(settings))}catch{/* Session only. */}
}

export function renderPlan(settings,w,h,dpr,limits){
  const {edge,mobile}=limits
  const {resolution}=settings
  const size=Math.max(1,w*h)
  const pixels=mobile?3686400:8294400
  const target=resolution>=2160?Math.sqrt(pixels/size):Math.min(dpr,
    Math.sqrt((resolution?resolution**2*16/9:pixels)/size))
  const ratio=Math.min(target,edge/Math.max(w,h))
  const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio))
  const scale=resolution===2700?Math.min(1.25,edge/Math.max(width,height)):1
  const sceneWidth=Math.round(width*scale),sceneHeight=Math.round(height*scale)
  // Limit multisample colour + depth storage independently of post effects.
  const area=sceneWidth*sceneHeight
  const budget=mobile?4608000:16777216
  const samples=[4,2,0].find(n=>n<=Math.min(settings.samples,limits.samples)&&n*area<=budget)
  return {...settings,width,height,sceneWidth,sceneHeight,samples,
    shadows:Math.min(settings.shadows,edge,mobile?2048:3072),
    textures:Math.min(settings.textures,edge,mobile?2048:4096),
    filtering:Math.min(settings.filtering,limits.filtering)}
}

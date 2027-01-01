import * as T from 'three'
import { Batch, canvas, random, S, tint } from '../rendering/geometry.js'
import { crownNormals,foliageLighting } from './foliage.js'
import { paintTrees } from './foliage-atlas.js'

// One mipmapped sheet for the whole route. The clear parts of the window
// surrounds, railings and shop displays let the actual glazing show through.
const width=2048, height=1024
const tiles={
  // Align the bottom of the leaf sprays with the ground when used as scrub.
  leaves:[0,0,512,454], oak:[512,0,512,454], fir:[1024,0,256,512],
  wild:[0,896,256,128], grass:[256,896,256,128], rail:[512,896,256,128],
  awning:[768,896,256,128], roof:[1024,896,256,128], brick:[1280,896,256,128],
  wheel:[1536,512,128,128], parking:[1664,512,128,128],
  clock:[1792,512,128,128], cycle:[1920,512,128,128],
  plate:[1536,640,128,64], grille:[1664,640,128,64],
  paving:[1792,640,256,128], shutters:[1536,704,128,192],
  door:[1664,704,128,192], hedge:[1792,768,256,128],
  field:[1536,896,256,128], spandrel:[1792,896,256,128]
}
export const shops=[
  ['Bäckerei', '#793a25', '#ffedca'],
  ['BUCHHANDLUNG', '#24403e', '#e9d2a4'],
  ['Apotheke', '#eff0e5', '#b62f31'],
  ['CAFÉ LUISE', '#254a52', '#eee2bc'],
  ['BLUMEN', '#4e5941', '#fff1de'],
  ['OPTIK', '#20344e', '#f1f0ec'],
  ['Markt am Tor', '#964536', '#fff4dc'],
  ['RADWERK', '#344146', '#f6bc52']
]
for(let i=0;i<8;i++){
  tiles['frame'+i]=[1280+(i%4)*192,Math.floor(i/4)*256,192,256]
  tiles['shop'+i]=[(i%4)*384,512+Math.floor(i/4)*192,384,192]
}

function rect(p,c,x,y,w,h) {
  p.fillStyle=c
  p.fillRect(x,y,w,h)
}
function line(p,c,w,...xy){
  p.strokeStyle=c;p.lineWidth=w
  p.beginPath()
  p.moveTo(xy[0],xy[1])
  for(let i=2;i<xy.length;i+=2)p.lineTo(xy[i],xy[i+1])
  p.stroke()
}
function oval(p,c,x,y,a,b,r=0){
  p.fillStyle=c
  p.beginPath();p.ellipse(x,y,a,b,r,0,2*Math.PI);p.fill()
}
function gradient(p,y,h,...colors){
  const g=p.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  return g
}
function text(p,font,c,word,x,y,w) {
  p.fillStyle=c;p.textAlign='center';p.font=font
  p.fillText(word,x,y,w)
}
const gray=n=>'rgb('+n+' '+n+' '+n+')'

function grass(p,r,wild) {
  for(let i=0;i<670;i++){
    const x=r()*256,h=(16+100*r()*r())*Math.min(1,(128-Math.abs(x-128))*.026)
    const col=['#949b57','#d1c674','#687643','#9caa50','#556e3a','#738845'][i%6]
    line(p,col,1+r()*1.7,x,128,x+r()*11-5,133-h*.55,x+(r()-.5)*h*.41,128-h)
    if(wild&&i%13===2)oval(p,['#e2cb51','#f0ece1','#9d8bb3'][i%3],x,128-h,2+r()*2,2)
  }
}
function windowFrame(p,i) {
  const modern=i>=4
  const rim=modern?'#aab0ad':'#ebdfce'
  const pane=modern?'#d6dad9':'#f6efe3'
  // Stone architrave, inner shadow, transom and the two casements.
  rect(p,'#716656',11,14,174,234)
  rect(p,rim,9,10,173,234)
  rect(p,'#a69a87',15,15,162,222)
  rect(p,pane,19,19,153,214)
  rect(p,'#5e605c',23,23,145,206)
  p.clearRect(26,26,139,200)
  if(i===2||i===5){
    for(const x of [26,135]){
      rect(p,'#beb7a5',x,27,30,197)
      for(let j=0;j<5;j++)rect(p,'#e1ddca',x+6*j,27,2+j%3,196)
    }
  }
  if(i%4===1||i%4===3){
    const h=(i%4===1?43:112)+(i<4?0:29)
    rect(p,'#494c44',26,26,139,h+6)
    for(let y=26;y<h+26;y+=5){
      rect(p,'#c7c4b8',26,y,139,4)
      rect(p,'#f1e9d8',26,y,139,1)
    }
  }
  if(!modern||i===4){
    rect(p,'#5d615f',92,25,11,205)
    rect(p,pane,91,23,8,207)
  }
  if(!modern) {
    rect(p,'#57574d',23,72,148,11)
    rect(p,pane,22,71,149,7)
    rect(p,'#8e8168',4,9,183,6)
    rect(p,'#f8ebd3',3,5,183,7)
    rect(p,'#ddd1b8',85,3,23,17)
    rect(p,'#fff3d4',84,2,24,4)
  }
  rect(p,'#b7ae9a',4,238,184,9)
  rect(p,'#fff5dc',3,234,184,6)
}
function displayCase(p,r,i){
  const warm=i===0||i===3||i===6
  rect(p,gradient(p,84,95,'#202930',warm?'#835731':'#45535d'),0,84,119,95)
  const goods=['#b46f36','#dbac68','#e2c5a1','#9b4140','#bcac87','#7a9975','#d7d4be']
  if(i===7){
    for(const x of [25,93]){
      oval(p,'#1c2123',x,148,19,24);oval(p,'#afb7ba',x,148,15,20)
      oval(p,'#444a4a',x,148,13,18)
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        line(p,'#8a9495',.7,x,148,x+14*Math.cos(a),148+18*Math.sin(a))
      }
    }
    const paint='#e2ae42'
    line(p,paint,3,24,148,57,148,78,116,43,116,24,148,57,148,36,101)
    line(p,paint,3,93,148,76,100,88,100);line(p,'#171b1f',5,26,100,42,100)
  }else if(i===3||i===4){
    if(i===3){
      rect(p,'#ccaa77',8,93,50,73);rect(p,'#293635',11,96,44,67)
      text(p,'bold 12px Georgia','#efebdb','Kaffee',32,111,34)
      for(let y=119;y<154;y+=6)rect(p,'#abaca0',17,y,20+15*r(),2)
    }
    for(let x=i===4?15:86;x<112;x+=24){
      const h=21+r()*47
      rect(p,'#b0613a',x-8,157,16,19)
      for(let j=0;j<20;j++){
        const k=x+r()*26-13,y=158-r()*h
        line(p,'#588047',1,x,156,k,y)
        oval(p,j%2?'#5c7935':'#84a25c',k,y+6,3,6,r()*6)
        if(i===4)oval(p,['#f8eca8','#ec9653','#e86878'][j%3],k,y,3,4)
      }
    }
  }else for(let s=0;s<3;s++){
    const y=116+24*s
    if(i===0){
      if(s===0){
        for(let j=0;j<9;j++){
          const x=7+j*13
          for(let k=0;k<2;k++)oval(p,k?'#b97438':'#f3ca86',x+r()*3,y-8-k*7,6,6,r())
        }
      }else if(s===1){
        for(let j=0;j<5;j++){
          const x=12+j*23
          oval(p,'#734832',x,y-6,11,8);oval(p,'#cd8c46',x,y-9,11,7)
          for(let l=-4;l<=6;l+=5)line(p,'#f3d9a1',1.8,x+l-1,y-14,x+l+1,y-9)
        }
      }else{
        for(let j=0;j<4;j++){
          const x=5+j*29
          rect(p,j%2?'#eec78f':'#a35c35',x,y-12,22,12)
          rect(p,'#f4e3c9',x,y-15,22,4)
          for(let k=0;k<3;k++)oval(p,'#b34c40',x+5+6*k,y-16,2,3)
        }
      }
    }else if(i===6){
      for(let j=0;j<36;j++)oval(p,['#ac4637','#a1b159','#e68a40'][s],6+r()*107,y-4-r()*13,4,5)
    }else if(i===5){
      for(let x=14;x<112;x+=31){
        line(p,'#d7c999',1.5,x-8,y-11,x+8,y-11)
        for(const dx of [-7,7]){
          oval(p,'#e5d6b3',x+dx,y-11,6,6)
          oval(p,'#202831',x+dx,y-11,4,4)
        }
      }
    }else for(let j=0;j<18;j++){
      const h=7+r()*14,c=goods[Math.floor(r()*goods.length)]
      const x=j*6.6
      rect(p,i===2?'#dce7e5':c,x,y-h,3+r()*3,h)
      rect(p,i===2?'#80a16c':'#d7c8ac',x,y-h+3,4,2)
    }
    rect(p,'#c6a575',0,y,119,3)
  }
}
function storeDisplay(p,r,i){
  const [name,base,ink]=shops[i]
  rect(p,base,0,0,384,192)
  p.clearRect(6,42,372,136)
  const warm=i===0||i===3||i===6
  for(let j=0;j<3;j++){
    const x=8+j*126
    rect(p,gradient(p,43,38,'#202930',warm?'#835731':'#45535d'),x,43,119,38)
    for(const dx of [19,58,99]){
      rect(p,'#2c3032',x+dx,44,2,12)
      oval(p,warm?'#ffcd72':'#f7f3dd',x+dx,57,9,2.4)
      const g=p.createRadialGradient(x+dx,58,0,x+dx,58,19)
      g.addColorStop(0,'#ffecb989');g.addColorStop(1,'#ffda8500')
      rect(p,g,x+dx-20,40,40,38)
    }
    if(j!==1){
      p.save();p.translate(x,0);displayCase(p,r,i);p.restore()
      const shine=gradient(p,85,90,'#a9c5e633','#819bb822','#cedbda19')
      rect(p,shine,x,85,119,90)
    }else{
      rect(p,'#334450',x,87,119,8)
      rect(p,base,x+6,43,12,136);rect(p,base,x+102,43,12,136)
      rect(p,base,x+56,45,6,137)
      rect(p,'#cab994',x+50,114,3,29)
      rect(p,ink,x+82,89,22,29)
      rect(p,'#555453',x+85,93,15,12)
    }
    rect(p,'#515552',x,80,119,4)
    if(j!==1){
      p.save()
      p.beginPath();p.rect(x,44,119,134);p.clip()
      for(const dx of [17,32,89]){
        line(p,'#b7d1dc22',dx===32?6:15,x+dx,167,x+dx+49,48)
      }
      rect(p,'#222c35',x+58,45,4,132);rect(p,'#a5a491',x+58,45,1.3,132)
      p.restore()
    }
    rect(p,base,x-4,43,7,137)
    rect(p,'#cbc7ae',x-3,43,1,137)
  }
  rect(p,ink,8,36,368,1)
  text(p,[0,3,6].includes(i)?'bold 29px Georgia':'bold 26px Arial',ink,name,192,29,351)
  rect(p,'#222829',0,40,384,4)
  rect(p,'#979587',0,178,384,3)
  rect(p,'#3b3e40',0,187,384,5)
}

function fixtures(p,tile,r){
  tile('rail',()=>{
    for(let i=0;i<17;i++){
      const x=8+i*15
      rect(p,'#2c3436',x,9,3,115)
      rect(p,'#626767',x,10,1,108)
      if(i%3===0)rect(p,'#272e33',x-1,12,6,105)
    }
    for(const y of [6,21,107,120])rect(p,'#252d30',0,y,256,5)
    rect(p,'#7c807a',0,4,256,3)
  })
  tile('wheel',()=>{
    oval(p,'#171c21',64,64,62,62)
    oval(p,'#292f34',64,64,56,56)
    oval(p,'#191d1e',64,64,51,51)
    oval(p,'#abb2b2',64,64,44,44)
    oval(p,'#4c5153',64,64,39,39)
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      line(p,'#c3c6c1',7,64,64,64+39*Math.cos(a),64+39*Math.sin(a))
    }
    oval(p,'#777e81',64,64,12,12)
    oval(p,'#e0e0d9',64,64,7,7)
  })
  tile('plate',()=>{
    rect(p,'#e7e8df',0,0,128,64);rect(p,'#2c5998',0,0,16,64)
    text(p,'bold 44px Arial','#30343a','KA · NR 71',71,49,102)
    text(p,'bold 19px Arial','#fff','D',8,52,10)
  })
  tile('grille',()=>{
    rect(p,'#171b21',0,0,128,64)
    for(let j=0;j<5;j++)rect(p,'#4a4b4c',0,5+j*12,128,3)
    rect(p,'#b8bdbd',0,0,128,3)
  })
  tile('parking',()=>{
    rect(p,'#f0ede3',0,0,128,128);rect(p,'#2c5a94',7,7,114,114)
    text(p,'bold 111px Arial','#f7f5eb','P',64,105,90)
  })
  tile('clock',()=>{
    oval(p,'#343c3e',64,64,62,62);oval(p,'#f4e3ba',64,64,58,58)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      line(p,'#343739',3,64+43*Math.cos(a),64+43*Math.sin(a),64+54*Math.cos(a),64+54*Math.sin(a))
    }
    line(p,'#353733',5,33,45,64,64,99,39)
  })
  tile('cycle',()=>{
    const c='#e9e9da'
    for(const x of [31,98]){
      p.beginPath();p.arc(x,81,23,0,Math.PI*2);p.strokeStyle=c;p.lineWidth=5;p.stroke()
    }
    line(p,c,5,31,81,62,81,87,52,48,52,31,81,62,81,41,38,34,38,52,38)
    line(p,c,5,98,81,81,32,96,32)
  })
  tile('door',()=>{
    rect(p,'#40352a',0,0,128,192)
    for(const x of [8,67]){
      rect(p,'#775339',x,6,53,178)
      for(const y of [12,135]){
        rect(p,'#443933',x+6,y,41,y===12?113:44)
        rect(p,y===12?'#38434a':'#604332',x+9,y+3,35,y===12?107:38)
      }
      rect(p,'#a57348',x+23,14,4,106)
    }
    rect(p,'#e1bf86',53,102,4,24)
  })
  tile('shutters',()=>{
    rect(p,'#888',0,0,128,192)
    for(let i=0;i<25;i++){
      rect(p,'#eee',10,10+i*7,108,5)
      rect(p,'#aaa',10,14+i*7,108,1)
    }
  })
  tile('awning',()=>{
    for(let i=0;i<12;i++)rect(p,i%2?'#f7e9ca':'#ac463c',i*21.35,0,22,128)
  })
  for(const name of ['roof','brick','paving']){
    tile(name,()=>{
      const roof=name==='roof', paving=name==='paving'
      const w=roof?9:32,h=roof?13:16
      rect(p,roof?'#767676':'#bcbcbc',0,0,256,128)
      for(let j=0;j<128/h;j++)for(let i=-1;i<=256/w;i++){
        const x=i*w+(roof?0:(j%2)*w*.5),y=j*h
        const shade=205+r()*50
        rect(p,gray(shade),x,y,w-1,h-1)
        if(roof){
          rect(p,'#aaa',x+4,y,3,h-1)
          rect(p,'#eee',x+3,y,1,h-2)
        }else if(!paving)rect(p,gray(shade*.79),x,y,w-1,1.5)
      }
    })
  }
  tile('hedge',()=>{
    rect(p,'#747474',0,34,256,94)
    for(let i=0;i<2600;i++){
      const x=r()*256,y=10+r()*118+r()*13
      oval(p,gray(78+(125-y)*.67+r()*91),x,y,3+r()*4,2+r()*2,r()*Math.PI)
    }
  })
  tile('field',()=>{
    rect(p,'#c3c3c3',0,0,256,128)
    for(let j=0;j<44;j++){
      rect(p,gray(160+r()*72),0,j*3,256,2)
      for(let i=0;i<47;i++)rect(p,gray(155+r()*98),r()*256,j*3,r()*9+2,1.5)
    }
  })
  tile('spandrel',()=>{
    rect(p,'#9b9180',0,0,256,128)
    rect(p,'#e8dcc5',4,3,248,118)
    rect(p,'#ad9e89',9,9,238,100)
    rect(p,'#d4c6ac',13,14,230,92)
    for(let i=0;i<4;i++)oval(p,'#f4e6cc',128,60,35,10,i*Math.PI/4)
    oval(p,'#b29b7b',128,60,9,9)
  })
}
function makeSheet() {
  // Keep the shop displays and street details on their original stream.
  const r=random(246156725)
  const map=canvas(width,height,p=>{
    function tile(name,draw) {
      const [x,y,w,h]=tiles[name]
      p.save()
      p.translate(x,y)
      p.beginPath();p.rect(0,0,w,h);p.clip()
      draw();p.restore()
    }
    paintTrees(p,tile)
    for(let i=0;i<8;i++){
      tile('frame'+i,()=>windowFrame(p,i))
      tile('shop'+i,()=>storeDisplay(p,r,i))
    }
    tile('wild',()=>grass(p,r,true));tile('grass',()=>grass(p,r,false))
    fixtures(p,tile,r)
  })
  // Main shader receives display-space colour, just like Batch.tone.
  map.colorSpace=T.NoColorSpace
  map.anisotropy=4
  return map
}

// Match the 246–350 m woodland transition in terrain.js. Use the horizontal
// distance from the train, including in the side windows and reflections.
// The same patch of foliage remains visible as the eye moves around it.
const ranges=new WeakMap()
export function detailRange(mat,radius){
  let range=ranges.get(mat.main)
  if(!range){
    range={value:new T.Vector2(246,350)}
    ranges.set(mat.main,range)
  }
  if(radius!==undefined){
    const end=radius-15
    range.value.set(end-Math.min(134,end*.30),end)
  }
  return range
}
const fadeTrees=/* glsl */ `
uniform vec2 uTreeRange;
bool sparseTree(float bias){
  vec2 rel=vWorld.xz-uHead.xz;
  float range=length(rel)+bias;
  if(range<=uTreeRange.x)return false;
  if(range>=uTreeRange.y)return true;
  vec3 p=vWorld-uOrigin;
  vec2 cell=(p.xz+vec2(.673,-.742)*p.y)*(.71/256.);
  float grain=textureLod(uNoise,cell,0.).g;
  // Several sprays overlap in a crown. Thin each one a little faster to
  // keep their combined coverage close to that of a single distant row.
  float density=1.-smoothstep(uTreeRange.x,uTreeRange.y,range);
  return smoothstep(.0,1.,grain)>=density*mix(.36,1.,density);
}
`

// Shared by the visible leaves and their shadows.
const cutout=/* glsl */ `
  // The untextured street batch has the default UV (0,0). All stamps
  // have a two-pixel inset. Let trunks disappear just before the leaves.
  bool bare=vSheet.x==0.;
  vec4 sheet=bare?vec4(1.):texture2D(uSheet,vSheet);
  // Keep the fine stems in distant mip levels and in their shadows.
  if(sheet.a<(vT.a==22. ? .369 : .44))discard;
  if(vT.a==22. && sparseTree(0.))discard;
  if(bare && vT.a==0. && sparseTree(19.))discard;
`

// Reuse the scene's lighting, fog, rain and time of day. Adding the map before
// lighting also keeps the distant leaf silhouettes the colour of the horizon.
const materials=new WeakMap()
function sheetMaterial(mat) {
  if(materials.has(mat.main))return materials.get(mat.main)
  const main=/void\s+main\s*\(\s*(?:void\s*)?\)\s*\{/
  const material=new T.ShaderMaterial({
    uniforms:{...mat.main.uniforms,uSheet:{value:null},uTreeRange:detailRange(mat)},
    vertexShader:'varying vec2 vSheet;\n'+mat.main.vertexShader.replace(main,'$&\n  vSheet=uv;'),
    defines:{LEAF_SHEET:1},
    fragmentShader:'varying vec2 vSheet;\nuniform sampler2D uSheet;\n'+mat.main.fragmentShader
      .replaceAll('vT.rgb','(vT.rgb*sheet.rgb)')
      .replace(main,foliageLighting+fadeTrees+`
$&${cutout}`),
    side:T.DoubleSide
  })
  // Branches cast leaf shadows, so the depth passes need the same wind and
  // cutout. Crowns overlap many times over seen from the sun. Spare those
  // passes the lighting and all of its inputs. See lens-shadows.js.
  const shadow=new T.ShaderMaterial({
    uniforms:material.uniforms,vertexShader:material.vertexShader,defines:material.defines,
    fragmentShader:`
      varying vec2 vSheet;
      varying vec4 vT;
      varying vec3 vWorld;
      uniform sampler2D uSheet,uNoise;
      uniform vec3 uHead,uOrigin;
      ${fadeTrees}
      void main(){
        ${cutout}
        gl_FragColor=vec4(0.);
      }`,
    side:T.DoubleSide,colorWrite:false
  })
  shadow.allowOverride=false
  material.userData.shadow=shadow
  mat.shared.add(shadow)
  material.onBeforeRender=shadow.onBeforeRender=()=>{
    const {uSheet}=material.uniforms
    if(!uSheet.value){
      uSheet.value=makeSheet()
      uSheet.value.anisotropy=mat.filtering??4
      mat.shared.add(uSheet.value)
    }
  }
  materials.set(mat.main,material)
  mat.shared.add(material)
  return material
}

export class Details extends Batch {
  constructor(){
    super()
    this.uv=[]
  }
  // Vertices run from the bottom-left of the stamp, counterclockwise.
  stamp(name,a,b,c,d,color=0xffffff,surface=S.matte,flip=false) {
    const [x,y,w,h]=tiles[name]
    const l=(x+2)/width,r=(x+w-2)/width,t=1-(y+2)/height,f=1-(y+h-2)/height
    // Grass already has a coloured texture. Crown sprays derive most
    // of their colour from the tree and local irradiance instead.
    const multiplier=name==='grass'||name==='wild'?1.04:1.5
    this.quad(a,b,c,d,surface===22?tint(color,multiplier):color,surface)
    this.uv.push(...(flip?[r,f,l,f,l,t,r,t]:[l,f,r,f,r,t,l,t]))
  }
  finish(mat,root) {
    if(!this.p.length)return
    const mesh=this.mesh(sheetMaterial(mat),root)
    // Trunks, boughs and fine roadside furniture share one untextured
    // batch. Use the same shader without duplicating buffers or draws.
    if(this.crowns)for(const child of root.children){
      if(child.material===mat.main&&!child.geometry.hasAttribute('uv'))child.material=mesh.material
    }
    crownNormals(mesh,this.crowns)
    mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  }
}

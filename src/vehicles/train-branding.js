import { canvas } from '../rendering/geometry.js'

export function avgMark(dark=false){
  return canvas(512,250,g=>{
    g.fillStyle=dark?'#15242c':'#f9ffff'
    g.transform(1,0,-.28,1,71,0)
    g.font='900 158px Inter';g.fillText('AVG',7,218,341)
    g.beginPath()
    g.moveTo(6,76);g.lineTo(112,67);g.quadraticCurveTo(202,48,243,9)
    g.lineTo(302,9);g.quadraticCurveTo(269,47,197,72)
    g.lineTo(440,72);g.lineTo(440,97);g.lineTo(6,97);g.fill()
    g.beginPath()
    g.moveTo(442,119);g.lineTo(442,148);g.quadraticCurveTo(383,157,353,216)
    g.lineTo(313,216);g.quadraticCurveTo(354,137,442,119);g.fill()
  })
}

export function makeLettering(id,white=true) {
  return canvas(512,230,(g,w,h)=>{
    g.fillStyle=typeof white==='string'?white:white?'#f8f8f6':'#202b34'
    if (id) {
      g.textBaseline='middle';g.textAlign='center';g.font='720 201px "Inter", sans-serif'
      g.fillText(id,w/2,h/2,w)
      return
    }
    g.transform(1,0,-.25,1,76,0)
    g.beginPath();g.moveTo(-20,67);g.lineTo(120,12);g.lineTo(380,12);g.lineTo(275,34);g.lineTo(124,34);g.fill()
    g.font='900 179px "Inter", sans-serif'
    g.fillText('VBK',49,193,428)
  })
}


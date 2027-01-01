// Pieces for the noise barriers at the three stops in Friedrichstal.
// Huguenots founded the village in 1699. It grew tobacco and asparagus, and
// has a mill on the Heglach. Its twin town is Saint-Riquier in Picardy.
export const friedrichstalSheets={
  'Friedrichstal St-Riquier-Platz':{
    seed:704,worn:.6,ink:'#1a1440',
    pieces:[
      ['SAINT RIQUIER',['#e8f3ff','#4f8dff','#1f2fa8']],
      ['station'],
      ['1870',['#ffe9b0','#ff8f3d','#a3283a']],
      ['abbey'],
      ['BIENVENUE',['#ffd9ea','#ff5a8c','#7a1fa8']]
    ]},
  'Friedrichstal Mitte':{
    seed:743,worn:.6,ink:'#12301f',
    pieces:[
      ['FRIEDRICHSTAL',['#fff27a','#ff8a2a','#d81e4a']],
      ['tobacco'],
      ['1699',['#d6f7ff','#3fb4ff','#3a34c2']],
      ['mill'],
      ['HUGENOTTEN',['#f0ffb0','#4fce6a','#0c7a68']],
      ['asparagus']
    ]},
  'Friedrichstal Nord':{
    seed:307,worn:.6,ink:'#0f2436',
    pieces:[
      ['HARDTWALD',['#e6ff8a','#4dbb45','#146b4c']],
      ['stags'],
      ['HEGLACH',['#d4fbff','#2fc0e0','#1c57b8']],
      ['kingfishers']
    ]}
}

export function friedrichstalMotifs({blob,shape,cloud,night,eyes,writing}){
  function line(g,points,colour,width){
    g.strokeStyle=colour;g.lineWidth=width;g.lineCap=g.lineJoin='round'
    g.beginPath();for(const [i,p]of points.entries())g[i?'lineTo':'moveTo'](...p);g.stroke()
  }
  const box=(g,x,y,w,h,fill,ink,width)=>shape(g,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill,ink,width)
  function flag(g,x,colours,ink,upright){
    line(g,[[x,232],[x,28]],ink,9)
    for(const [i,c]of colours.entries())upright?box(g,x+5+i*44,36,44,84,c):box(g,x+5,36+i*28,132,28,c)
    g.lineWidth=7;g.strokeStyle=ink;g.strokeRect(x+5,36,132,84)
  }
  return {
    // The station of 1870 stood beside the present stop Friedrichstal Nord:
    // a plastered house with a steep gable and a lower annex in front.
    station(g,r,ink){
      const sky=g.createLinearGradient(0,10,0,240)
      sky.addColorStop(0,'#3a4fd0');sky.addColorStop(.55,'#ff8fa0');sky.addColorStop(1,'#ffd873')
      shape(g,[[20,238],[44,18],[984,24],[1004,238]],sky,ink,9)
      for(const [x,y]of [[880,72],[640,52]])for(const [u,d]of [[-26,14],[0,21],[27,13]])blob(g,x+u*1.2,y,d,'#fff1e4')
      const wall='#ffedc8',shade='#e9c795',slate='#48506e',glass='#33508f'
      // Trackside with its row of windows, under the long slate roof.
      box(g,560,112,262,112,shade,ink,8)
      shape(g,[[440,30],[716,30],[846,116],[572,116]],slate,ink,8)
      g.globalAlpha=.35
      for(const k of [1,2,3])line(g,[[440+k*33,30+k*21.5],[716+k*32,30+k*21.5]],ink,4)
      g.globalAlpha=1
      shape(g,[[640,84],[640,50],[672,34],[704,50],[704,84]],wall,ink,6);box(g,659,54,26,24,glass,ink,4)
      box(g,520,14,28,34,'#c4523f',ink,6)
      // Gable end with the round window and the frieze below the eaves.
      shape(g,[[318,224],[318,112],[440,32],[562,112],[562,224]],wall,ink,8)
      line(g,[[392,80],[408,80],[408,70],[472,70],[472,80],[488,80]],'#c79a62',6)
      shape(g,[[292,120],[440,18],[588,120],[578,136],[440,42],[302,136]],slate,ink,7)
      blob(g,440,98,15,glass,ink,6)
      for(const x of [470,518]){box(g,x-13,124,26,34,glass,ink,5);line(g,[[x,126],[x,156]],'#fff6e0',3)}
      box(g,470,176,34,48,'#7c4a2c',ink,6);box(g,518,176,26,30,glass,ink,5)
      // Annex.
      shape(g,[[228,224],[228,166],[330,108],[432,166],[432,224]],'#fff6df',ink,8)
      shape(g,[[206,174],[330,96],[454,174],[446,188],[330,118],[214,188]],slate,ink,7)
      box(g,316,136,28,24,glass,ink,5)
      for(const x of [264,372])box(g,x,184,28,28,glass,ink,5)
      // Awning over the platform, with the name of the station.
      for(const x of [596,690,784,850])line(g,[[x,166],[x,222]],'#8a5a33',9)
      for(const x of [625,737,812])box(g,x-13,184,26,38,glass,ink,5)
      shape(g,[[552,140],[838,140],[872,170],[552,170]],'#a8653a',ink,7)
      box(g,582,138,250,34,'#1b3f8f',ink,5)
      for(const {strokes}of writing('FRIEDRICHSTAL',{x:594,y:145,w:226,h:20},()=>.5,'wedge',.8))
        for(const {path}of strokes)line(g,path,'#ffffff',4)
      // A steam engine waits in front.
      for(const [u,v,d]of [[96,82,20],[74,58,26],[116,40,17]])blob(g,u,v,d,'#fff6ee',ink,5)
      box(g,88,104,20,36,ink)
      shape(g,[[66,138],[164,138],[164,196],[66,196]],'#2b3350',ink,7)
      shape(g,[[158,196],[158,112],[214,112],[214,196]],'#1f8a5a',ink,7)
      box(g,170,124,30,28,'#ffe9a8',ink,5);shape(g,[[150,100],[222,100],[222,114],[150,114]],'#d8322f',ink,5)
      blob(g,68,166,13,'#ffe45c',ink,5);shape(g,[[62,196],[34,220],[84,220]],'#d8322f',ink,5)
      for(const x of [92,134,182]){blob(g,x,206,18,'#d8322f',ink,6);blob(g,x,206,6,'#ffffff')}
      line(g,[[92,206],[182,206]],'#dfe6f2',5)
      line(g,[[32,229],[992,229]],ink,9)
      // Signal arm and a tree on the right.
      line(g,[[916,224],[916,70]],'#eef2fa',9);shape(g,[[906,76],[966,50],[974,68],[914,96]],'#e4002c',ink,5)
      blob(g,960,162,34,'#3aa655',ink,7);blob(g,948,150,11,'#a6e06a');line(g,[[960,196],[960,224]],ink,11)
    },
    // The abbey church between the French flag and the flag of Baden.
    abbey(g,r,ink){
      cloud(g,r,['#6fd0ff','#fff3c9','#3f7de0'],ink)
      const stone='#fff2d2',dark='#d8b98a'
      box(g,328,128,368,100,dark,ink,8)
      shape(g,[[316,130],[356,88],[668,88],[708,130]],'#5a6b9a',ink,7)
      for(const x of [352,404,620,672]){
        shape(g,[[x-14,212],[x-14,164],[x-12,150,x-4,144,x,138],[x+4,144,x+12,150,x+14,164],[x+14,212]],'#3558c9',ink,5)
      }
      box(g,440,46,144,182,stone,ink,8)
      for(const x of [440,512,584]){box(g,x-9,40,18,188,dark,ink,5);shape(g,[[x-13,42],[x,8],[x+13,42]],stone,ink,5)}
      for(const x of [476,548])shape(g,[[x-14,106],[x-14,76],[x-12,64,x-4,60,x,54],[x+4,60,x+12,64,x+14,76],[x+14,106]],'#3558c9',ink,5)
      blob(g,512,138,30,'#ffd23d',ink,6)
      for(let k=0;k<8;k++){const a=k*Math.PI/4;blob(g,512+18*Math.cos(a),138+18*Math.sin(a),7,k%2?'#e4002c':'#2f6fe0',ink,3)}
      blob(g,512,138,7,'#ffffff',ink,3)
      shape(g,[[484,228],[484,200],[486,186,502,182,512,172],[522,182,538,186,540,200],[540,228]],'#8a4a1c',ink,6)
      line(g,[[512,182],[512,226]],ink,4)
      flag(g,130,['#1f3fb0','#ffffff','#e4002c'],ink,true)
      flag(g,768,['#ffd21f','#d8202c','#ffd21f'],ink,false)
    },
    tobacco(g,r,ink){
      cloud(g,r,['#ffd45e','#fff4c0','#ff9a4a'],ink)
      for(const [i,x]of [150,391,633,874].entries()){
        line(g,[[x,234],[x,70]],ink,17);line(g,[[x,234],[x,70]],'#5f9e3a',8)
        for(const [k,[d,y,l]]of [[-1,196,112],[1,186,112],[-1,146,92],[1,136,92],[-1,100,64],[1,94,64]].entries()){
          const tip=[x+d*l,y+6-k*2],fill=['#2f8f3f','#58b548','#8ccf4a'][(k>>1)%3]
          shape(g,[[x,y],[x+d*l*.25,y-48,x+d*l*.75,y-42,...tip],[x+d*l*.7,y+26,x+d*l*.25,y+24,x,y]],fill,ink,7)
          line(g,[[x+d*5,y-1],[x+d*l*.8,y+2]],'#dcf59a',5)
          for(const u of [.35,.55])line(g,[[x+d*l*u,y],[x+d*l*(u+.1),y-17]],'#dcf59a',3)
        }
        // Pink trumpet flowers on top.
        for(const [u,v]of [[-32,54],[0,34],[32,54]]){
          line(g,[[x,80],[x+u,v]],ink,10)
          for(let k=0;k<5;k++){const a=k*Math.PI*.4+i;blob(g,x+u+12*Math.cos(a),v+12*Math.sin(a),8,'#ff7fb4',ink,4)}
          blob(g,x+u,v,10,'#ff7fb4');blob(g,x+u,v,6,'#fff6b0')
        }
      }
    },
    // The mill on the Heglach with its wheel.
    mill(g,r,ink){
      const sky=g.createLinearGradient(0,10,0,240)
      sky.addColorStop(0,'#35b8ff');sky.addColorStop(1,'#fff0a8')
      shape(g,[[20,238],[44,18],[984,24],[1004,238]],sky,ink,9)
      blob(g,150,76,34,'#ffd21f',ink,6)
      shape(g,[[24,236],[30,176],[180,150,320,178,470,184],[470,236]],'#6fc04a',ink,7)
      for(const [x,d]of [[96,32],[196,26],[940,36]]){line(g,[[x,214],[x,160]],ink,11);blob(g,x,148,d,'#2f9e4a',ink,7);blob(g,x-9,138,d*.3,'#a6e06a')}
      box(g,300,96,300,122,'#fff2d6',ink,8)
      shape(g,[[276,100],[340,28],[560,28],[624,100]],'#c94a3c',ink,8)
      for(const x of [318,392,466,540]){
        line(g,[[x,102],[x,214]],'#8a4f2a',7)
        if(x<540){box(g,x+24,118,28,32,'#3558a8',ink,5);line(g,[[x,214],[x+74,160]],'#8a4f2a',6)}
      }
      line(g,[[304,158],[596,158]],'#8a4f2a',7)
      shape(g,[[408,72],[450,40],[492,72]],'#fff2d6',ink,6);blob(g,450,60,7,ink)
      const cx=716,cy=134
      g.strokeStyle=ink;g.lineWidth=30;g.beginPath();g.arc(cx,cy,80,0,Math.PI*2);g.stroke()
      g.strokeStyle='#b9773c';g.lineWidth=16;g.stroke()
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6+.2,p=d=>[cx+d*Math.cos(a),cy+d*Math.sin(a)]
        if(k%2)line(g,[p(8),p(72)],'#b9773c',9)
        line(g,[p(72),p(101)],ink,15);line(g,[p(74),p(99)],'#ffcf7a',7)
      }
      blob(g,cx,cy,15,'#ffd23d',ink,6)
      line(g,[[600,134],[700,134]],ink,12)
      for(const [i,colour]of ['#7fdcff','#2f8fe0'].entries()){
        const y=200+i*18,p=[[470-i*60,238],[470-i*60,y]]
        for(let x=470-i*60;x<960;x+=88)p.push([x+22,y-17,x+46,y-15,x+58,y],[x+66,y+7,x+78,y+6,x+88,y])
        shape(g,[...p,[1000,238]],colour,ink,6)
      }
      for(let i=0;i<9;i++)blob(g,640+r()*170,190+r()*22,4+r()*5,'#ffffff')
    },
    asparagus(g,r,ink){
      cloud(g,r,['#ff86b4','#ffe0ec','#8d4fe0'],ink)
      for(const [i,x]of [180,512,844].entries()){
        const green=i===1
        for(const [k,u]of [-84,84,-44,44,0].entries()){
          const top=[74,70,50,54,30][k],fill=green?['#4f9e3a','#4f9e3a','#6fbf4a','#6fbf4a','#93d85c'][k]:['#e6dcc0','#e6dcc0','#f4ecd4','#f4ecd4','#fffaf0'][k]
          const tip=green?'#6a4fa8':'#cfa6dc'
          shape(g,[[x+u-21,236],[x+u-19,top+34],[x+u-19,top+12,x+u-9,top,x+u,top-8],[x+u+9,top,x+u+19,top+12,x+u+19,top+34],[x+u+21,236]],fill,ink,7)
          shape(g,[[x+u-14,top+26],[x+u-14,top+10,x+u-6,top+4,x+u,top-2],[x+u+6,top+4,x+u+14,top+10,x+u+14,top+26],[x+u,top+38]],tip)
          for(const v of [top+58,top+104])shape(g,[[x+u-10,v+10],[x+u,v-8],[x+u+10,v+10]],tip,ink,3)
        }
        shape(g,[[x-112,160],[x+112,160],[x+112,196],[x-112,196]],['#e4002c','#ffd21f','#1583e0'][i],ink,7)
        for(const d of [-1,1])shape(g,[[x,178],[x+d*44,152],[x+d*44,204]],['#ff6a7c','#fff08a','#6fc2ff'][i],ink,6)
        blob(g,x,178,12,'#ffffff',ink,5)
        eyes(g,x,86,12,ink)
        g.strokeStyle=ink;g.lineWidth=5;g.beginPath();g.arc(x,108,10,.2,Math.PI-.2);g.stroke()
      }
    },
    stags(g,r,ink){
      night(g,r,['#0d3b4f','#1f8f7a','#ffd36b'],ink)
      for(let i=0;i<12;i++){
        const x=62+i*82,h=[150,112,136,96][i%4]
        for(const k of [0,1,2])shape(g,[[x-44+k*9,232-k*h*.27],[x,232-h*(.5+k*.25)],[x+44-k*9,232-k*h*.27]],i%2?'#135c46':'#1c7a52',ink,5)
      }
      for(const [i,x]of [236,512,788].entries()){
        const fill=['#d98a4a','#b5693a','#e0a060'][i]
        for(const [colour,width]of [[ink,17],['#ffe9b8',8]])for(const d of [-1,1]){
          line(g,[[x+d*16,96],[x+d*46,72],[x+d*66,34]],colour,width)
          line(g,[[x+d*40,76],[x+d*32,38]],colour,width)
          line(g,[[x+d*55,54],[x+d*88,46]],colour,width)
        }
        shape(g,[[x-52,236],[x-34,160],[x+34,160],[x+52,236]],fill,ink,8)
        for(const d of [-1,1])shape(g,[[x+d*28,108],[x+d*50,88,x+d*82,92,x+d*90,104],[x+d*76,126,x+d*46,130,x+d*30,124]],fill,ink,7)
        shape(g,[[x-38,102],[x-30,80,x+30,80,x+38,102],[x+38,150,x+24,196,x,200],[x-24,196,x-38,150,x-38,102]],fill,ink,8)
        shape(g,[[x-19,162],[x-14,146,x+14,146,x+19,162],[x+16,190,x+8,198,x,198],[x-8,198,x-16,190,x-19,162]],'#fff0d8',ink,5)
        shape(g,[[x-11,164],[x+11,164],[x,178]],ink)
        for(const d of [-1,1]){blob(g,x+d*20,122,10,'#ffffff',ink,5);blob(g,x+d*19,124,5,ink)}
      }
    },
    kingfishers(g,r,ink){
      cloud(g,r,['#8ff0d0','#eafff6','#2fa8c9'],ink)
      // Reeds along the water.
      for(let i=0;i<15;i++){
        const x=70+i*63,y=70+i*37%80
        line(g,[[x,236],[x+6,y]],'#2f8f4a',8)
        if(i%2)line(g,[[x+5,y+34],[x+6,y]],'#8a4f2a',19)
      }
      for(const [i,x]of [190,512,834].entries()){
        line(g,[[x-104,204],[x+110,194]],ink,19);line(g,[[x-104,204],[x+110,194]],'#a8693a',9)
        g.save();g.translate(x,124);g.rotate([-.08,.06,-.12][i])
        shape(g,[[44,40],[96,78],[80,92],[28,66]],'#1c57c9',ink,7)
        shape(g,[[-46,-16],[-20,-26,40,-6,58,40],[50,78,-8,86,-36,56],[-54,34,-58,6,-46,-16]],'#ff8f2e',ink,8)
        shape(g,[[-14,-14],[36,-14,72,24,74,58],[40,62,2,40,-14,-14]],'#1f8fe8',ink,7)
        for(const [u,v]of [[14,8],[30,22],[44,38]])blob(g,u,v,5,'#9ff0ff')
        shape(g,[[-68,-34],[-66,-74,-4,-82,4,-38],[6,-10,-30,4,-52,-6],[-64,-14,-68,-22,-68,-34]],'#1f8fe8',ink,8)
        shape(g,[[-62,-30],[-136,-14],[-62,-14]],'#2b3350',ink,6)
        shape(g,[[-40,-22],[-20,-30,-6,-22,-4,-12],[-18,-4,-34,-8,-40,-22]],'#ff8f2e',ink,4)
        blob(g,-42,-42,11,'#ffffff',ink,5);blob(g,-45,-41,5,ink)
        for(const u of [-12,10])line(g,[[u,70],[u,80]],'#e4002c',8)
        g.restore()
      }
    }
  }
}

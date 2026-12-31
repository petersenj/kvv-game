// Places in world metres. Yaw 0 looks south, a quarter turn looks east.
// Fountain and café positions © OpenStreetMap contributors, 2026-12-31, the
// layout of the terraces from the aerial photo of LGL Baden-Württemberg.
// Colours and boards are invented, none of the cafés carries its real name.
const north=Math.PI,east=Math.PI/2,west=-Math.PI/2
const person=(x,z,yaw,k,pose)=>({kind:'people',x,z,yaw,k,pose})

const market=[
  {kind:'fountain',x:5345.7,z:512,yaw:.03},
  {kind:'stall',x:5329.6,z:508.6,yaw:north,goods:'fruit',seed:3},
  {kind:'stall',x:5334.4,z:508.6,yaw:north,colors:[0xb23b34,0xe4e1d8],goods:'flowers',seed:4},
  {kind:'stall',x:5339.2,z:508.6,yaw:north,colors:[0xd9a13a,0xe4e1d8],goods:'bread',seed:6},
  {kind:'stall',x:5338.6,z:518.8,yaw:north,colors:[0x4b7a45,0xe4e1d8],goods:'fruit',seed:7},
  {kind:'van',x:5330.6,z:519.2,yaw:north},
  // Customers and stallholders
  person(5329.6,509.4,north,5),person(5334.7,509.4,north,1),person(5339,509.4,north,8),person(5338.4,519.6,north,2),
  person(5329,506.3,0,0),person(5330.3,506.1,.2,9,'idle'),person(5334.2,506.2,-.1,6),person(5338.8,506.1,.15,3),person(5340.1,505.7,-.4,10),
  person(5337.7,516.2,0,7),person(5339.4,516,.2,11),person(5329.4,517,.1,4),person(5331,516.8,-.1,9),
  // Talking near the fountain and looking at it
  person(5349.6,508.9,-2.1,1),person(5350.6,508.3,-1.2,8),person(5350.3,507.3,-.3,3,'phone'),
  person(5342.3,514.6,2.2,6),person(5344.4,516,2.9,0),person(5333.6,513.4,1.3,2),person(5334.7,513.7,-1.8,7)
]
const cafes=[
  // North of the tracks, under two cream parasols
  {kind:'cafe',x:5341.4,z:493.2,yaw:0,tables:4,gap:1.75,parasols:2,r:1.5,color:0xe9dfc4,chairs:0xa2333a,seed:2},
  // Beside the choir of the church
  {kind:'cafe',x:5351,z:524.8,yaw:west,tables:3,rows:2,parasols:2,r:1.4,color:0xd9b04a,chairs:0x5f7f79,seed:5},
  // On the pavement in front of the house
  {kind:'cafe',x:5354.05,z:544.4,yaw:west-.37,tables:4,gap:1.9,chairs:0x7b5a3e,seed:8}
]

// More terraces along Pfinztalstraße and Schlossplatz, where the aerial
// photo shows parasols, and people on their way through the old town.
const terraces=[
  {kind:'cafe',x:5250.6,z:489.9,yaw:0,tables:4,gap:1.7,parasols:2,r:1.2,color:0xb8322a,chairs:0x3a3d3f,seed:11},
  {kind:'cafe',x:5277.7,z:490.6,yaw:0,tables:3,gap:1.6,parasols:2,r:1.15,color:0xe9d9c0,chairs:0xc7a06a,seed:12},
  {kind:'cafe',x:5289.8,z:524.4,yaw:0,tables:3,rows:2,parasols:2,r:1.4,chairs:0x6b7a52,seed:13},
  {kind:'cafe',x:5369,z:494.9,yaw:0,tables:3,gap:1.8,chairs:0x9c7550,seed:14},
  {kind:'cafe',x:5444.9,z:498.4,yaw:0,tables:4,gap:1.8,parasols:2,r:1.4,color:0x3b4043,chairs:0x3a3d3f,seed:15},
  {kind:'cafe',x:5477,z:502.2,yaw:0,tables:5,gap:1.8,parasols:4,r:1.1,color:0xd0565a,chairs:0xd8d3c8,seed:16},
  // Corner of Eichelgasse, below a red awning on the wall 1.15 m behind the tables
  {kind:'cafe',x:5580.5,z:492.03,yaw:.172,tables:5,gap:1.7,awning:9.6,wall:1.13,color:0xb43a45,chairs:0x4a3a30,seed:18}
]
const passers=[
  person(5204,486.6,north,4),person(5205.1,486.9,-2.7,1),person(5236.5,489.2,1.2,8,'phone'),
  person(5301,490.6,north+.2,2),person(5313.2,491.6,1.4,5),person(5314.3,491.7,-1.5,10),person(5328,490.9,north,7),
  person(5386,495,north,3),person(5402.3,496.3,.5,0),person(5403.1,497.2,-2.4,6),person(5425.5,496.4,north-.2,9),
  person(5461.8,502,-.6,11,'phone'),person(5517,524.5,1.5,1),person(5518.1,524.7,-1.6,4),person(5539.4,528,2.6,8)
]
const walk=(points,who,speed)=>({kind:'walk',x:points[0][0],z:points[0][1],points,who,speed})
const walks=[
  walk([[5192,486.4],[5212,487.4],[5238,488.8],[5241,489.4],[5238,489.9],[5212,488.5],[5192,487.4],[5189,486.8]],[[.05,2],[.4,9],[.42,6],[.75,0]],1.2),
  walk([[5288,490.6],[5310,491.2],[5330,491.8],[5333,492.4],[5330,492.9],[5310,492.3],[5288,491.6],[5285,491.1]],[[.1,5],[.33,11],[.6,1],[.88,8]],1.15),
  walk([[5353,512],[5354.6,503.8],[5356.5,503.4],[5356.3,514],[5353.5,528],[5351.8,541],[5348.4,552],[5347,551.6],[5350.4,540],[5353.2,528]],[[.05,3],[.3,7],[.55,10],[.8,4]],1.25),
  walk([[5380,496.4],[5410,496.6],[5432,497.4],[5435,498.1],[5432,498.5],[5410,497.7],[5380,497.4],[5377,496.9]],[[.02,6],[.25,2],[.5,9],[.7,5]],1.3),
  walk([[5504,521],[5520,520.4],[5543,519],[5546,520.4],[5543,522],[5525,527],[5506,527.6],[5502,524]],[[.1,0],[.35,8],[.62,3],[.85,11]],1.1)
]
export const scenes=[...market,...cafes,...terraces,...passers,...walks]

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
  {kind:'cafe',x:5350.7,z:524.8,yaw:west,tables:3,rows:2,parasols:2,r:1.4,color:0xd9b04a,chairs:0x5f7f79,seed:5},
  // On the pavement in front of the house
  {kind:'cafe',x:5354.6,z:544.6,yaw:west-.37,tables:4,gap:1.9,chairs:0x7b5a3e,seed:8}
]
export const scenes=[...market,...cafes]

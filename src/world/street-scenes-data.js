// Places in world metres. Yaw 0 looks south, a quarter turn looks east.
// Café positions © OpenStreetMap contributors, 2027-01-01, the
// layout of the terraces from the aerial photo of LGL Baden-Württemberg.
// Colours and boards are invented, none of the cafés carries its real name.
const north=Math.PI,east=Math.PI/2,west=-Math.PI/2
const person=(x,z,yaw,k,pose)=>({kind:'people',x,z,yaw,k,pose})

const market=[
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
  {kind:'cafe',x:5369,z:494.9,yaw:0,tables:3,gap:1.8,chairs:0x9c7550,seed:14},
  {kind:'cafe',x:5444.9,z:498.4,yaw:0,tables:4,gap:1.8,parasols:2,r:1.4,color:0x3b4043,chairs:0x3a3d3f,seed:15},
  {kind:'cafe',x:5477,z:502.2,yaw:0,tables:5,gap:1.8,parasols:4,r:1.1,color:0xd0565a,chairs:0xd8d3c8,seed:16},
  // Corner of Eichelgasse, below a red awning on the wall 1.15 m behind the tables
  {kind:'cafe',x:5580.5,z:492.03,yaw:.172,tables:5,gap:1.7,awning:9.6,wall:1.13,color:0xb43a45,chairs:0x4a3a30,seed:18}
]
// Beer garden south of the stop at Schlossplatz, inside a low stone wall. The
// outline is from OpenStreetMap, the hut closes the gap on its eastern side.
// It opens at the south-western corner. Trees hide the tables in the photo.
const gate=(x,z)=>Object.assign([x,z],{gate:true})
const garden=[
  {kind:'wall',x:5476.9,z:531.7,height:1,seed:40,points:[[5489.3,532.95],[5476.9,531.7],[5475.64,544],gate(5477,546.46),[5488.9,547.7],[5488.9,538.5]]},
  {kind:'cafe',x:5484,z:535.1,yaw:north-.1,tables:3,gap:2.5,benches:true,planters:false,seed:41},
  {kind:'cafe',x:5483,z:542,yaw:north-.1,tables:3,gap:2.5,rows:3,benches:true,planters:false,seed:42},
  // Around the three trees between the garden and the stop
  {kind:'bed',x:5479,z:523.4,seed:43,points:[[5479,523.4],[5478.6,527.9],[5499,529.6],[5499.4,525]]},
  {kind:'parasol',x:5486.6,z:537.6,yaw:-.1,r:1.2},
  {kind:'parasol',x:5484.3,z:541,yaw:-.1,r:1.2}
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
// Terraces along Durlacher Allee and in the Alter Schlachthof. The houses
// there stand about 15 degrees off the grid. Terraces which no line can see,
// behind houses or garden walls, are left out.
const allee=-.27
const oststadt=[
  // Gottesauer Platz. The trees hide the tables beside the pub in the photo.
  {kind:'cafe',x:1910.6,z:-420.6,yaw:west+allee,tables:5,gap:1.9,parasols:2,r:1.4,color:0x4b6f4a,chairs:0x7b5a3e,seed:21},
  // Around the corner, facing the stop
  {kind:'cafe',x:1919.4,z:-431.5,yaw:north+allee,tables:4,gap:1.8,parasols:2,r:1.4,color:0x4b6f4a,chairs:0x7b5a3e,seed:22},
  // Tullastraße, in front of the bakery and the restaurant beside it
  {kind:'cafe',x:2471.4,z:-322.2,yaw:allee,tables:3,gap:1.7,chairs:0x9c7550,seed:23},
  {kind:'cafe',x:2488.4,z:-324,yaw:allee,tables:6,gap:1.9,rows:2,parasols:2,r:2.2,color:0x54585a,chairs:0x3a3d3f,seed:24},
  {kind:'cafe',x:2502.8,z:-321.2,yaw:allee,tables:5,gap:1.9,rows:2,parasols:4,r:1.1,color:0xa63a40,chairs:0x3a3d3f,seed:25},
  {kind:'cafe',x:2514.6,z:-329,yaw:east+allee,tables:5,gap:2.1,parasols:3,r:1.7,color:0xa63a40,chairs:0x3a3d3f,seed:26},
  // Alter Schlachthof, both sides of the tracks at the gate
  {kind:'cafe',x:2379.6,z:-263,yaw:allee,tables:2,gap:2,rows:2,parasols:1,r:1.9,chairs:0x8a6446,seed:27},
  {kind:'cafe',x:2395,z:-266.8,yaw:allee,tables:5,gap:2,rows:2,parasols:2,r:1.9,chairs:0x8a6446,seed:28},
  {kind:'cafe',x:2399,z:-272.6,yaw:allee,tables:5,gap:2,rows:2,parasols:2,r:1.9,chairs:0x8a6446,seed:29},
  {kind:'cafe',x:2418,z:-236.2,yaw:allee,tables:4,gap:2.2,rows:2,parasols:2,r:1.8,chairs:0x5b4332,seed:30},
  {kind:'cafe',x:2416.3,z:-230.2,yaw:allee,tables:4,gap:2.2,rows:2,parasols:2,r:1.8,chairs:0x5b4332,seed:31},
  {kind:'cafe',x:2414,z:-224.3,yaw:allee,tables:4,gap:2.2,rows:2,parasols:2,r:2,chairs:0x5b4332,seed:32},
  // On the side of the park
  {kind:'cafe',x:2227.1,z:-310,yaw:west,tables:6,gap:2.05,parasols:4,r:1.35,chairs:0x6b7a52,seed:37}
]
// People talking, and walks along the footpaths beside the line.
const oststadtPeople=[
  person(1904.4,-417,1.97,4),person(1905.6,-417.5,-1.17,9),
  person(2509.6,-317.4,1,2),person(2510.6,-316.8,-2.1,7),person(2401.8,-235,2.3,11),person(2402.6,-235.7,-.85,5),
  walk([[1900,-441.9],[1916.5,-439.2],[1935,-433.4],[1954,-427.5],[1955.7,-427.6],[1954,-428.5],[1935,-434.3],[1916.5,-440.1],[1900,-442.8],[1898.4,-442.7]],[[.05,3],[.3,8],[.33,1],[.7,10]],1.2),
  walk([[2434,-330.1],[2456,-323.7],[2478,-317.2],[2498,-311.4],[2499.5,-311.4],[2498,-312.3],[2478,-318.1],[2456,-324.5],[2434,-330.9],[2432.5,-331]],[[.04,6],[.22,0],[.24,9],[.7,4]],1.25),
  walk([[2508,-309.5],[2526,-304.1],[2545,-298.4],[2546.6,-298.5],[2545,-299.3],[2526,-305],[2508,-310.4],[2506.5,-310.4]],[[.1,5],[.45,2],[.75,8]],1.15),
  walk([[2379.5,-256.6],[2385.5,-254.9],[2391,-256],[2398,-258.7],[2404,-262.8],[2409,-268.4],[2408.6,-269.6],[2403.3,-263.9],[2397.5,-259.8],[2390.8,-257.1],[2385.5,-256],[2380,-257.6]],[[.08,1],[.11,7],[.6,3]],1.2)
]
export const scenes=[...market,...cafes,...terraces,...garden,...oststadt,...passers,...walks,...oststadtPeople]

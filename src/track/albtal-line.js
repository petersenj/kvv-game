// Alb valley line between Albtalbahnhof and Dammerstock. Distances are metres
// from the stop at Albtalbahnhof.
export const soloFrom=800,soloEnd=920

// OSM rail flags: 1 tram, 2 light rail, 4 service track. The main line above
// the underpass and the crossovers between the two tracks are left out.
export const albtalRunning=flags=>!!(flags&3)&&!(flags&4)

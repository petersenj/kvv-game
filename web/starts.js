// Shareable URLs and matching social previews for the same simulation.
// Each entry uses the normal route controls. The optional hash has priority.
export const starts=[
  {
    path:'',route:'',image:'karlsruhe',
    wide:'01-durlacher-tor',tall:'21-durlacher-tor-hoch',
    title:'Stadtbahn Karlsruhe · 3D-Fahrsimulator',
    description:'Vom Durlacher Tor bis ins Murgtal. Fahre im Führerstand, stell die Weichen oder teste den Sprint 320 auf der S4.',
    alt:'Spielaufnahme der Linie 1 in der unterirdischen Station Durlacher Tor'
  },
  {
    path:'sprint',route:'linie=S4&start=de:08215:1550:1:1&sprint&kamera=4',image:'sprint',
    wide:'25-sprint-rinklingen',tall:'28-sprint-rinklingen-hoch',
    title:'Sprint 320 · Stadtbahn Karlsruhe',
    description:'Mit dem 20 Meter kurzen Schnellzug über die Brücke nach Bretten. Starte die freie Fahrt und bestimme selbst, auf welches Gleis es geht.',
    alt:'Spielaufnahme des weiß-roten Sprint 320 am Bahnsteig in Bretten-Rinklingen'
  },
  {
    path:'bretten',route:'linie=S4&start=08215:1551&kamera=6',image:'bretten',
    wide:'26-bretten-bahnhof',tall:'27-bretten-bahnhof-hoch',
    title:'Bretten Bahnhof · Stadtbahn Karlsruhe',
    description:'Steig in Bretten am Bahnhof aus oder fahre die S4 weiter Richtung Öhringen-Cappel. Eine 3D-Simulation im Browser.',
    alt:'Spielaufnahme der S4 und der Bahnsteige am Bahnhof Bretten aus der Vogelperspektive'
  },
  {
    path:'hbf',route:'linie=2&start=k89&kamera=6',image:'hauptbahnhof',
    wide:'02-bahnhofsvorplatz',tall:'24-bahnhof-hoch',
    title:'Karlsruhe Hauptbahnhof · Stadtbahn Karlsruhe',
    description:'Starte mit der Linie 2 auf dem Bahnhofsvorplatz. Erkunde den Bahnsteig und fahr weiter in Richtung Knielingen Nord.',
    alt:'Spielansicht mit zwei Stadtbahnen vor dem Karlsruher Hauptbahnhof'
  }
]

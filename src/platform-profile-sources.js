// Provenance of the profiles. Read by the consistency tests, kept out of
// the standalone HTML. Raster evidence marks *where* the grade changes.
// Heights above the running rail come from published platform data.
//
// The projected station coordinate s used in platform-profile.js is nx*x+nz*z.
// At any witness point (x,z) the survey coordinates in EPSG:25832 are
// (456000+station.origin[0]+x, 5428000-station.origin[1]-z).
// Along each mapped boarding edge, compare the median raster level 0.65 to
// 1.85 m inside the lip with the track bed 1.05 to 2.55 m outside. Inspect
// both flanks of islands. Ignore spikes from poles, roofs and interpolation
// in occluded areas. The track bed is lower than the running surface. Never
// use the measured difference as a nominal boarding height.
//
// LGL BW. Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0
// https://opengeodata.lgl-bw.de/data/dom1/dom1_32_{E}_{N}_2_bw.zip
// https://opengeodata.lgl-bw.de/data/dgm/dgm1_32_{E}_{N}_2_bw.zip
// https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C
// Dates below are the acquisition/update dates from the LAS-derived tiles.
// The two-kilometre (E,N) tile names cover four one-metre grids each.
// Ramp ends read from grids are approximate, generally within 1–3 m.
//
// ©GeoBasis-DE / LVermGeoRP 2026, dl-de/by-2-0, http://www.lvermgeo.rlp.de
// https://geobasis-rlp.de/data/{dom1,dgm1}/current/tif/{dom1,dgm1}_32_453_5452_1_rp_2026.tif
// License: https://www.govdata.de/dl-de/by-2-0
// OSM geometry and tags © OpenStreetMap contributors, ODbL 1.0.
// https://www.openstreetmap.org/copyright
// w = way, r = relation. Remove the polygon suffix .0 for the OSM ID.
//
// DB article numbers below resolve in the official index used by
// scripts/build-db-platforms.py. The register link refers to timetable 2026.
export const profileSources={
  DB:'https://www.dbinfrago.com/web/bahnhoefe/leistungen/stationsnutzung/stationshalt/stationsausstattung',
  ISR:'https://geoviewer.deutschebahn.com/maps/#/context/ISR/275618',
  AVG:'https://www.avg.info/fileadmin/user_upload/avg/Dateien/Geschaeftskunden/Infrastruktur/AVG_Stationen_Ausstattungsmerkmale_Stand_261013.pdf'
}

export const profileEvidence={
  k90:{
    db:'Karlsruhe-Hbf-12677310',tiles:['455_5426'],date:'2022-02-19',
    // At 1/2 and 3/4 the west crossings bottom out near 120.69 m NHN.
    // Flat surfaces on either side are near 121.08 and 121.45 m.
    // The eastern end of 11/12 drops 0.38 m around s=248.5.
    // The roof hides 102, and the ground grid does not resolve its ramp.
    ids:['r3210509.0','r3210510.0','r3210507.0']
  },
  '08215:1551':{
    db:'Bretten-12675070',tiles:['477_5430'],date:'2020-01-15',
    // Track 1. The western rise at s=-58…-54 and eastern descent at
    // s=68…80 match the 38, 55 and 20 cm sections. The eastern low
    // section continues beyond the available OSM outline. Do not extend it.
    ids:['w35935123']
  },
  '08216:32142':{
    avg:'Gernsbach (RGS)',tiles:['451_5400','451_5402'],date:'2022-03-03',
    // Both sides rise near s=-106. On track 1 the deck rises from 160.67
    // to 160.84 m NHN. The short northern part is lower. The measured
    // division is about 58/140 m, independent of the order in the AVG row.
    ids:['w192922858']
  },
  '08211:1847':{
    db:'Baden-Baden-12676246',tiles:['439_5404'],date:'2022-03-03',
    // Track 1. The high centre reaches 126.46–126.52 m NHN. Low portions
    // at both ends are near 126.30 and 126.34 m.
    ids:['r3144246.0']
  },
  '08215:1856':{
    db:'Bruchsal-12670836',tiles:['469_5440'],date:'2022-02-09',
    // 1a/1b: w318196182, w338402140. 2a/2b: w338402143, w318196175.
    // 3a/3b: w318196181, w338402145. Opposite grades around s=31.
    // The final low section of 6 cannot be located in the shared outline.
    ids:['r4294349.0','r4294350.0']
  },
  '08215:1855':{
    avg:'Bruchsal Gewerbliches Bildungszentrum (RBRZ)',
    tiles:['467_5438','469_5438'],date:'2022-02-09',
    // The AVG table lists the 55 cm sections. Edges w1414846525,
    // w1414846526 and w1414949705 locate the additional 76 cm sections.
    // The rise from 112.05 m to 112.25 m is visible on both sides.
    ids:['w184740597','w184740598']
  },
  k801:{
    db:'Karlsruhe-Durlach-12671692',tiles:['459_5426'],date:'2022-02-19',
    // Track 1 rises at s=-112…-100, about 90 m into the outline.
    // 2/5 uses the common joints of edges w1411479708 and w1411479709.
    // 6/9 uses w318100245, w1411479706 and w1411479707. The DB split
    // on 9 supersedes one uniform height tag on w172146435.
    ids:['w131484495','r19400180.0','r4292306.0']
  },
  '08216:1844':{
    db:'Rastatt-12676716',tiles:['441_5412'],date:'2022-03-05',
    // OSM ramp=yes between r19340913/r3145324 and r3145325/r19340914.
    ids:['w1413810850','w1413810853']
  },
  '08215:1854':{
    avg:'Untergrombach (RURB)',tiles:['467_5436'],date:'2022-02-09',
    // OSM height=0.55;0.76 at the connectors. High ends have their own
    // 76 cm tags and low ends adjoin w299879349 and w299879350.
    ids:['w1429255957','w1429268380','w1429255958','w1429268381']
  },
  '08226:3558':{
    db:'Sinsheim-Museum-Arena-12674064',tiles:['491_5454'],date:'2017-02-05',
    // Only the 144 m long high section 1a is in the simulation. On 2,
    // the ground profile descends from 165.84 to 165.68 m at s=-3…4.
    ids:['w194448555','w194448557']
  },
  '07334:32637':{
    isr:'RGE, STEL_ID 253226',tiles:['453_5452'],date:'2026',
    // ISR system heights and both OSM height tags agree. The RLP grid
    // confirms lower boarding levels at tracks 3 and 4. Only the two edge
    // heights are specified, the in-game cross slope is interpolated.
    ids:['w197518270','w197518271']
  },
  '08216:32827':{
    osm:'w520515222, height=0.55',tiles:['451_5404'],date:'2022-03-03',
    ids:['w520515222']
  }
}

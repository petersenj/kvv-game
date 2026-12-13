// Supplement the imported station catalogue without changing its source
// polygons. Nominal heights are centimetres over rail, usable lengths metres.
// One published face or a list of heights does not define a 3D surface.
const register=id=>'https://geoviewer.deutschebahn.com/geoviewer-geoserver/wfs?service=WFS&version=1.1.0&request=GetFeature&typeName=ISR:ISR_V_GEO_BAHNSTEIG_ISR&outputFormat=application/json&viewParams=LANG%3ADE%3BJAHR%3A2026%3BSTEL_ID%3A'+id
const woerth={
  operator:'NVP Germersheim 2004–2008',
  source:'https://www.vrn.de/mam/verbund/vergabestelle/dokumente/nvp_landkreis_germersheim.pdf#page=11',
  height:.55
}

// §1.6 of the district plan specifically names the three June 2003
// openings. The later network target on p. 12 does not substantiate any
// height for the earlier Bienwaldhalle and Bürgerpark stops.
const additions={
  '07334:1736':{w318114709:woerth},
  '07334:1738':{w118243899:woerth},
  '07334:1739':{w61555377:woerth},
  k90:{
    // DB lists two built lengths (55 m and 124 m). Only the ISR gives
    // a usable length. The position of the change under the roof is unknown.
    w173915486:{
      operator:'DB',
      source:'https://www.dbinfrago.com/web/bahnhoefe/leistungen/stationsnutzung/stationshalt/stationsausstattung/Karlsruhe-Hbf-12677310',
      publishedHeights:[38,76],listedLength:163,lengthSource:register(252009)
    }
  },
  k1521:{
    // RGZ. OSM edge w318095742 faces DB track 3. Track 4 from the
    // register is not the other face of this island, which faces track 2.
    'r4292224.0':{publishedFaces:{'3':{operator:'DB',source:register(251948),height:38,length:129}}}
  }
}

export function withPlatformEvidence(stations){
  const result={...stations}
  for(const [id,updates] of Object.entries(additions)){
    const station=stations[id]
    if(!station)continue
    const platforms=station.platforms.map(p=>{
      const extra=updates[p.osm]
      return !extra||p.operator?p:{...p,...extra}
    })
    result[id]={...station,platforms}
  }
  return result
}

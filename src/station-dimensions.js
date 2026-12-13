// Public records for street tram platforms only. Heights are above the
// running rail, in cm. Lengths are published in metres. Neither the size
// of the OSM polygon (often including ramps) nor the accessibility symbol
// on a KVV line diagram establishes an exact passenger boarding height.
//
// The simulator is dated December 2026. Waldstadt reopened on 23 November.
// In Daxlanden the five finished stops have new kerbs. Kirchplatz and the
// two VBK faces in Durlach station still have their pre-2027 profiles.
const reference='https://rp.baden-wuerttemberg.de/fileadmin/RP-Internet/Karlsruhe/Abteilung_1/Referat_17/_DocumentLibraries/'
const documents={
  wald:reference+'Planfeststellungsbeschluesse/Haltestellen_Waldstadt/Planfeststellungsbeschluss_2022-02-28.pdf',
  dax:reference+'haltestellen_daxlanden/haltestellen_daxlanden_pfb.pdf',
  nuss:reference+'Haltestellen_Thomas-Mann-Strasse_bis_Nussbaumweg/Anlg._01_Massnahmenbeschreibung.pdf',
  west:reference+'ka_umbau_haltestellen_yorckstr_ua/Planunterlagen/Anlg._02_Bautechnische_Beschreibung.pdf',
  durlach:reference+'Bahnhof_Durlach/PFB_Bhf._Durlach_2023-04-06.pdf',
  huebsch:'https://web1.karlsruhe.de/ris/oparl/bodies/0001/downloadfiles/00650849.pdf',
  avg:'https://www.avg.info/fileadmin/user_upload/avg/Dateien/Geschaeftskunden/Infrastruktur/AVG_Stationen_Ausstattungsmerkmale_Stand_261013.pdf',
  hbf:'https://www.heilbronn.de/fileadmin/daten/stadtheilbronn/formulare/rathaus/aktuelles/bekanntmachungen/Willy-Brand-Platz_Februar_2024/01_Willy-Brand-Platz-PlaFe_Erlaeuterungsbericht_UE.pdf'
}
const completion={
  wald:'https://www.kvv.de/unternehmen/presse/pressemitteilungen/meldungen/bahnverkehr-in-der-waldstadt-und-in-durlach-rollt-ab-montag-wieder.html',
  dax:'https://www.vbk.info/service/baustellen/baumassnahmen-daxlanden.html',
  west:'https://www.kvv.de/fileadmin/user_upload/kvv/Dateien/Fahrplaene_Netzplaene/Schiene/Linienverlaufsplaene-Karlsruhe.pdf#page=2',
  durlach:'https://www.kvv.de/unternehmen/presse/pressemitteilungen/meldungen/vbk-gleise-im-bahnhof-durlach-werden-2027-barrierefrei-umgestaltet.html',
  hbf:'https://www.stadtwerke-heilbronn.de/swh/aktuelles/meldungen/Bahnhofsvorplatz2.php'
}

// Each list is per station group AND public track code. Do not copy
// heights between differently numbered stops at the same intersection.
const records=new Map()
function add(id,ref,record){
  if(!records.has(id))records.set(id,new Map())
  records.get(id).set(ref,record)
}
function official(id,codes,key,page,cm,lengths){
  const operator=key==='avg'?'AVG':key==='hbf'?'SWH':'VBK'
  const source=documents[key]+'#page='+page
  for(const [i,ref] of codes.split(' ').entries()){
    const height=Array.isArray(cm)?cm[0]:cm
    const length=Array.isArray(lengths)?lengths[i]:lengths
    const record={operator,height,source}
    if(completion[key])record.confirmation=completion[key]
    if(Array.isArray(cm))record.heights=cm
    if(length)record.length=length
    add(id,ref,record)
  }
}
official('k1201','1 2 3 4','avg',1,15,80)
official('k802','11 12','durlach',27,[38,15])
official('k41','1 2','west',8,[34,55])
official('k41','3','west',9,34,76)
official('k1101','1 2','west',20,34,35)
official('k521','1 2','west',27,34,[30,36])
official('k315','1 2','dax',32,34,38)
official('k302','1 2','dax',33,34,40)
official('k303','1 2','dax',35,34,[37,39])
official('k304','1 2','dax',28,0)
official('k305','1 2','dax',39,34,40)
official('k306','1 2','dax',41,34,40)
official('k404','1 2','wald',30,34,66)
official('k405','1 2','wald',32,34,66)
official('k406','1 2','wald',33,34,66)
official('k407','1 2','wald',34,34,70)
official('k408','1 2','wald',35,34,66)
official('k505','1 2','huebsch',2,0)
official('08121:1114','1 2 3','hbf',12,55,[68,66,66])

// Explicit way tags from OpenStreetMap contributors (ODbL), Geofabrik
// Karlsruhe and Stuttgart extracts, 11 December 2026. A second way is a
// separate height section on the same numbered face.
function mapped(id,codes,height,ways,second=[],secondHeight=55){
  const url=way=>'https://www.openstreetmap.org/way/'+way
  for(const [i,ref] of codes.split(' ').entries()){
    const record={operator:'OSM',height,source:url(ways[i])}
    if(second[i]){
      record.heights=[height,secondHeight]
      record.secondSource=url(second[i])
    }
    add(id,ref,record)
  }
}
mapped('au','1 2',34,[477779373,477779378],[1353973789,1353973790])
mapped('go','1 2',34,[187432355,188205229],[348702630,350143750])
mapped('k3','3 4 5 6',34,[627247618,627247617,611802998,611802997])
mapped('k7','1a 2a',34,[36101027,36101028])
mapped('k7','1b 2b',55,[601129873,601129876])
mapped('k7n','3 4',34,[171924093,362152763])
mapped('k9','1 2',34,[36099892,36099886],[814885640,814885641])
mapped('k10','1 2',34,[162541229,162541230],[766689268,766689269])
mapped('k11','1 2',34,[322658556,322658558])
mapped('k18','1 2',5,[846782446,84950891])
mapped('k37w','5 6',34,[312276685,312276686])
mapped('k45','1 2',34,[35978345,35978346])
mapped('k51','1 2',34,[149713578,149713579])
mapped('k51w','3 4',34,[347661273,347661274])
mapped('k61','3 4',34,[264603484,248466784])
mapped('k61e','1 2',34,[981377874,981377870],[981377871,981377873])
mapped('k62','3 4',34,[145344299,145344300],[394891003,394891009],15)
mapped('k63','1 2',34,[34628533,34628532])
mapped('k64','1 2',34,[165707759,165707758])
mapped('k71','1 2',34,[981386146,981386145],[981386147,981386148])
mapped('k80','3 4',34,[355540569,162257669])
mapped('k83','1 2',34,[98309821,98309823])
mapped('k84','1 2 3',15,[160708971,160708973,160708967])
mapped('k85','1 2',34,[937994901,937994900],[937994906,937994907])
mapped('k85','3 4',34,[247200157,247200143])
mapped('k91','1 2',34,[447038905,447038910])
mapped('k98','1 2',34,[150386194,150386191])
mapped('k101','1a 2a',34,[1307033758,1307033759])
mapped('k101','1b 2b',55,[5006190,5006189])
mapped('k104','1 2',13,[532765858,185269306])
mapped('k105','2b',55,[161570187])
mapped('k106','1 2',13,[36862747,161575520])
mapped('k201','1 2',34,[35979607,35979606])
mapped('k204','1 2',34,[1124986536,160397707])
mapped('k205','1 2',34,[160397373,183546668])
mapped('k206','1 2',34,[160760953,160760949])
mapped('k209','1 2',34,[158900327,158900328])
mapped('k231','1 2',34,[98641928,98223151])
mapped('k233','1 2',34,[52598458,52598460])
mapped('k237','1 2',34,[878754739,878754738])
mapped('k238','1 2',34,[132653410,878754731])
mapped('k239','1 2',34,[724722913,724722912])
mapped('k240','2',34,[813639288])
mapped('k313','1 2',34,[497755228,416450450])
mapped('k314','1',34,[159071064])
mapped('k401','1 2',15,[172133013,172133015])
mapped('k402','1 2',34,[134650834,134631650])
mapped('k402s','3 4',34,[134650835,134650836])
mapped('k403','1 2',15,[251653713,251653714])
mapped('k411','1 2',34,[52583425,52583426])
mapped('k504','1 2',34,[675537853,159496167])
mapped('k507','1 2',34,[425658337,425658322],[425658346],15)
mapped('k508','1 2',15,[366888403,166143062])
mapped('k603','1 2',34,[604967251,604967253])
mapped('k611','2',34,[158022617])
mapped('k622','1 2',34,[171935452,171935456])
mapped('k623','1 2',34,[171936462,171936463])
mapped('k626','1 2',34,[536294427,536294425])
mapped('k1106','1',34,[445993281])
mapped('k3017','1 2',34,[159190657,359668626])
mapped('k3102','3 4',34,[178402591,42617989])
mapped('k3301','1 2',34,[52598462,52598461])
mapped('k4500','1 2',34,[542718647,152994132])
mapped('mu','1a 2a 3 4',34,[311375937,221060836,221060838,221060837])
mapped('mu','1b 2b',55,[221060835,311375936])
mapped('08215:1153','11 12',34,[192598137,192598138])
mapped('08215:1501','1',34,[404270238])
mapped('08215:210','1 2',34,[188869248,158914258])
mapped('08215:32052','1 2',34,[161451137,161451138])
mapped('08215:32296','1 2',34,[161451139,161451140])
mapped('08215:32704','3 4',34,[194471251,194471252])
mapped('08121:1123','1 2',55,[96606399,96606399])
mapped('08121:23','1',15,[261419581],[286359611])
mapped('08121:24','1',15,[261419580],[286359594])
mapped('08121:137','1 2',55,[96606412,96606410])
mapped('08121:173','1 2',55,[96606409,96606394])
mapped('08121:3032','1 2',55,[96606423,96606398])
mapped('08121:3033','1 2',55,[96606422,96606404])
mapped('08121:31001','1 2',55,[227106525,227106525])
mapped('08121:31002','1 2',55,[1409735668,1409735669])
mapped('08121:31003','1 2',55,[1409573995,1409573996])
mapped('08121:31004','1 2',55,[1409759509,1409759508])
mapped('08121:31501','1 2',55,[1409780632,1409780631])

// VBK scheme for the four S2 stops, confirmed by subsequently surveyed
// 34 cm faces. The mapped outlines also include sloping approaches.
for(const [id,page,length] of [['k204',11,66],['k205',14,66],['k206',18,66],['k209',22,69]]){
  for(const record of records.get(id).values()){
    Object.assign(record,{length,lengthSource:documents.nuss+'#page='+page})
  }
}

// NVBW, BFRK_Haltesteig.csv, SPNV, survey August 2021. Licence dl-de/by-2-0
// https://www.govdata.de/dl-de/by-2-0. Steiglaenge_m values by DHID.
// These are physical lengths, not usable train lengths. Do not use the
// old two-track survey for Heilbronn Hbf, which was subsequently rebuilt.
const nvbw='https://www.nvbw.de/fileadmin/user_upload/service/open_data/haltestellen/SPNV/BFRK_Haltesteig.csv'
for(const [id,pair] of Object.entries({
  1123:[71,71],137:[66,66],173:[107.5,106],3032:[66,66.5],3033:[75,75],
  31001:[80,80],31002:[80,80],31003:[80,80],31004:[80.3,80],31501:[75,75]
})){
  const rows=records.get('08121:'+id)
  for(const [i,length] of pair.entries()){
    const row=rows.get(String(i+1))
    Object.assign(row,{length,lengthSource:nvbw})
  }
}

// A pass-through or a different arm of a junction may lack a public
// track designation. Return null in that case, never a renderer default.
export function tramDimensions(stop,ref=stop?.platformCode){
  const rows=records.get(stop?.id)
  if(!rows)return null
  const code=String(ref||'').trim().toLowerCase()
  // Both faces of the Hauptallee island belong to the same surveyed
  // platform. Some Heilbronn GTFS trips do not specify a platform code.
  if(!code&&stop.id==='08121:1123')return rows.get('1')
  return rows.get(code)||null
}

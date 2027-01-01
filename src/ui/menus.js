import {graceSeconds} from '../simulation/driver-plan.js'
import {punctuality,timetableClock} from '../simulation/timetable.js'
import {openRouteMenu} from './route-menu.js'
import {openSchedule} from './schedule-menu.js'
import {openChangelog} from './changelog.js'
import {graphicsMenu,bindGraphics} from './graphics-menu.js'
import {switchPanel} from './switch-panel.js'
import {paintStyle} from '../network/line-colors.js'
import { $,icon,meters,setupRoute } from './ui.js'
import { fanSign,vehicleDrawing } from './wayfinding.js'
import { coupledVehicle } from '../vehicles/vehicle-layout.js'
import { makeService, plannedService, shortestPath } from '../network/network.js'
import { returnPath } from '../network/terminal-rails.js'
import { modes } from '../world/world.js'
import { contact, independent, introduction, projectDetails } from './project-info.js'
import { mailDraft, tripReport } from './feedback.js'
const duration=s=>Math.floor(s/60)+' min '+String(Math.floor(s%60)).padStart(2,'0')+' s'
const web=typeof __WEB__!=='undefined'&&__WEB__
export function menus(api){
  const menu=$('menu')
  let disposeMenu
  function clean(){
    disposeMenu?.()
    disposeMenu=null
    menu.onkeydown=null
  }
  function show(title,body,wide=false){
    api.lock()
    clean()
    menu.className=wide?'wide':''
    menu.innerHTML=`<div class="dialogHead">${fanSign}<div><small>Stadtbahn Karlsruhe</small><h2 id="modalHeading">${title}</h2></div>
      <button id="dismiss" aria-label="Schließen">${icon('close')}</button></div>${body}`
    if(!menu.open)menu.showModal()
    menu.scrollTop=0
    $('dismiss').onclick=close
  }
  function close(){
    if(api.sim.finished)finish()
    else api.resume()
  }
  menu.oncancel=e=>{e.preventDefault();close()}
  menu.addEventListener('click',e=>{
    if(e.target!==menu)return
    const {x,y,right,bottom}=menu.getBoundingClientRect()
    if(e.clientX<x||e.clientY<y||e.clientX>right||e.clientY>bottom)close()
  })
  function routes(custom=false,browse=false,normal=false){
    disposeMenu=openRouteMenu(api,show,{custom,browse,normal})
  }
  function points(){switchPanel(api,show)}
  function settings(){
    const {sim,world,sound}=api
    const group=(id,names,choice)=>`<div class="segments" id="${id}">${names.map((n,i)=>`<button aria-pressed="${choice===i}" data-index="${i}">${n}</button>`).join('')}</div>`
    const page=world.limits.mobile?1:0
    show('Einstellungen',`${group('settingPages',['Fahrbetrieb','Grafik'],page)}
      <div class="settings" id="driveSettings"><small>Wetter</small>${group('light',[icon('sun')+' Tag',icon('moon')+' Nacht'],+sim.night)}
      ${group('weather',['Klar',icon('rain')+' Regen'],+sim.rain)}
      <div class="driveClock"><label for="driveTime"><small>Spieluhr</small></label>
        <input id="driveTime" type="time" value="${timetableClock(sim.timetableTime)}"></div>
      ${sim.free?`<div class="driveSign">
        <label><small>Linie</small><input id="driveLine" maxlength="4" placeholder="E" autocomplete="off"></label>
        <label><small>Zielanzeige</small><input id="driveTarget" maxlength="40" placeholder="Automatisch" autocomplete="off"></label>
      </div>`:''}
      <small>Zeitfaktor</small>${group('rate',['1×','2×','4×','8×'],Math.log2(api.rate))}
      <small>Bremsassistent bei Linienfahrt</small>${group('assist',['Aus','An'],+sim.assist)}
      <small>Lokale Haltestellenansagen</small>${group('speech',['Aus','An'],+sound.announcements)}
      </div>${graphicsMenu(world.limits.mobile)}<button class="confirm" id="apply">Weiterfahren</button>`)
    const bind=(id,change)=>$(id).querySelectorAll('button').forEach(button=>button.onclick=()=>{
      change(+button.dataset.index)
      $(id).querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n===button)))
    })
    const clock=$('driveTime')
    clock.onchange=()=>{
      sim.setClock(clock.value)
      clock.value=timetableClock(sim.timetableTime)
    }
    bind('light',i=>{sim.night=!!i;clock.value=timetableClock(sim.timetableTime)})
    bind('weather',i=>sim.rain=!!i)
    if(sim.free){
      const line=$('driveLine'),target=$('driveTarget')
      line.placeholder=sim.service.rail?sim.service.id:'E'
      line.value=sim.customLine||''
      target.value=sim.customTarget||''
      line.oninput=target.oninput=()=>{
        sim.setSign(line.value,target.value)
        if(line.value!==sim.customLine)line.value=sim.customLine
        if(!world.walk)setupRoute(sim)
      }
    }
    bind('assist',i=>sim.assist=!!i);bind('speech',i=>sound.announcements=!!i)
    bind('rate',i=>api.time(2**i))
    const update=bindGraphics(world)
    const showPage=i=>{
      $('driveSettings').hidden=i!==0
      $('picture').hidden=i!==1
      update()
    }
    bind('settingPages',showPage)
    showPage(page)
    $('apply').onclick=api.resume
  }
  function help(){
    const keys=[['W / S','Beschleunigen / bremsen'],['Leertaste','Notbremse'],[', / .','Blinker links / rechts'],['T','Türen am Bahnsteig bedienen'],['C / 1–6','Kamera wechseln · 6 für den Überblick'],['7','Bei offenen Türen aussteigen oder zum Zug zurückkehren'],['W A S D','Am Bahnsteig gehen, mit Umschalt schneller gehen'],['Maus','Ziehen zum Umsehen, Scrollen zum Zoomen, Doppelklick zum Zentrieren'],['G','Freie Fahrt ein- oder ausschalten'],['Q / E','Nächste Weiche umstellen'],['X','Im Stand wenden'],['Z','Im Stand zum Sprint 320 oder zurück wechseln'],['V','In freier Fahrt dauerhaft beschleunigen'],['A','Autopilot ein- oder ausschalten'],['R','Verpassten Halt korrigieren'],['B / M','Klingel / Ton umschalten'],['L / O','Netzplan / Station ansehen'],['I','Fahrplan der Linienfahrt'],['P','Pause'],['F / H','Vollbild / Anzeigen ausblenden'],['+ / −','Zeitfaktor ändern'],['N / J','Nacht / Regen umschalten']]
    show('Steuerung',`<p>Schließe mit T die Türen. Halte W zum Fahren und bremse mit S. Halte möglichst am H-Schild und öffne mit T die Türen. An langen Bahnsteigen darfst du auch mehr als 7 m abweichen, wenn alle Türen am Bahnsteig liegen.</p>
     <p>Öffne mit L den Netzplan. Mit „+ Über“ wählst du bis zu vier Zwischenhalte. Der Richtungstausch kehrt ihre Reihenfolge um. Unter „Höhenprofil“ siehst du die Steigungen.</p>
     <p>Öffne in den Einstellungen „Fahrbetrieb“, um die Spieluhr zu stellen. Wechsle mit G in die freie Fahrt, um dort auch Linie und Ziel einzutragen. Leere beide Felder für die automatische Beschilderung.</p>
     <p>Mit I öffnest du den Fahrplan deiner Linienfahrt. Die Türfreigabe zählt als Ankunft. Ab ${graceSeconds + 1} Sekunden Verspätung gibt es Abzug. Zeigt die Linienfahrt „Gegenverkehr“, warte vor dem eingleisigen Abschnitt, bis der Countdown endet.</p>
     <p>Mit 2 sitzt du im Führerstand. D wechselt zur Nahansicht. Ziehe den linken Hebel zum Fahren nach oben und zum Bremsen nach unten. Beim Loslassen rollt die Bahn. Klicke oder tippe auf die Tasten am Pult. Der grüne Taster öffnet die Türen, der rote daneben schließt sie.</p>
     <p>In der freien Fahrt stellst du mit Q oder E die nächste Weiche. Klicke oben auf das Weichensymbol für eine Vorschau. Die Eingabetaste übernimmt die Wahl. Esc verwirft sie. Mit Z wechselst du im Stand zum Sprint 320. Der kurze Zug fährt bis zu 320 km/h. Die Linienfahrzeuge erreichen im Spiel bis zu 160 km/h.</p>
     <p>Das runde Schild zeigt das Streckenlimit. Ein gelber Rand mit ≈ markiert eine Schätzung. Der Pfeil darüber kündigt das nächste Limit an. Der Bremsassistent und der Autopilot bremsen vor niedrigeren Limits. Je nach Fahrzeug erreichst du in der Linienfahrt 80 oder 100 km/h. In der freien Fahrt kannst du das Limit manuell überschreiten.</p>
     <p>Öffne mit O eine Regionalstation und wähle „Gleisfahrt“. Stelle die Richtung und das Startgleis ein. Mit Q oder E wählst du den nächsten Gleisweg. Am Ende des kartierten Gleises hält der Zug. Mit X wechselst du den Führerstand.</p>
     <div class="keyTable">${keys.map(([k,v])=>`<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>
     <button id="credits">Datenquellen & Hinweise</button><button id="back">Zurück</button>`)
    $('back').onclick=pause;$('credits').onclick=credits
  }
  function credits(){
    show('Datenquellen',`<p>Privater Fahrsimulator. Die Halte und Fahrwege basieren auf offenen Daten. Das Spiel vereinfacht Gleise, Weichen, Zugtypen, Stationen und Fahrzeiten. Die angezeigten Werte gelten nur im Spiel.</p>
    <p class="csdNote"><strong><a href="https://www.csd-karlsruhe.de/" target="_blank" rel="noopener noreferrer">CSD Karlsruhe · <time datetime="2027-06-05">5. Juni 2027</time></a></strong>
    Marktplatz &amp; Schlossplatz</p>
    <details><summary>Lizenztexte für Code und Schriften</summary>
    <p>Der Simulatorcode, Three.js und fflate stehen unter der MIT-Lizenz. Für Inter und Barlow Condensed gilt die SIL Open Font License 1.1. Die Datenquellen haben eigene Bedingungen.</p>
    <pre id="licenseText"></pre></details>
    <p>DB-Regionalzüge und S-Bahnen nach dem <a href="https://www.mobidata-bw.de/dataset/soll-fahrplandaten-baden-wurttemberg" target="_blank" rel="noopener">Sollfahrplan der NVBW / MobiData BW®</a> vom 26.12.2026 (<a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener">dl-de/by-2-0</a>). Für das Spiel auf ausgewählte gemeinsame Streckenabschnitte und Gleise begrenzt und komprimiert.</p>
    <p>Linienfolgen, Haltestellen und Abfahrtstafeln aus <a href="https://www.kvv.de/fahrplan/fahrplaene/open-data.html" target="_blank" rel="noopener">KVV GTFS</a> vom 11.12.2026 (CC0). Das Netz enthält ausgewählte Linienvarianten von VBK und AVG. Die S4 und S5 bedienen je nach Fahrt den Nahverkehrshalt Durlach Bahnhof oder den Bahnhof Karlsruhe-Durlach.</p>
    <p>Die Lichtsignale stehen an kartierten Orten. Ihre Anzeigen folgen vereinfacht dem gewählten Fahrweg. Alle Abfahrten und Fahrzeuge sind lokal simuliert. Es gibt keine Verbindung zu Echtzeitdaten.</p>
    <p>Als Vorlagen dienen der <a href="https://www.avg.info/fileadmin/user_upload/kvv/Dateien/Fahrplaene_Netzplaene/Umgebungsplaene/KVV-Umgebungsplan_Karlsruhe-Hauptbahnhof-Vorplatz.pdf" target="_blank" rel="noopener">KVV-Plan für den Bahnhofsvorplatz</a>, die <a href="https://www.vbk.info/service/die-kombiloesung/stadtbahntunnel.html" target="_blank" rel="noopener">VBK-Tunnelstationen</a> und der <a href="https://www.avg.info/index.php?id=1791" target="_blank" rel="noopener">AVG-Fahrzeugtyp ET 2010</a>.</p>
    <p>Bodentexturen von <a href="https://polyhaven.com/en/license" target="_blank" rel="noopener">Poly Haven (CC0)</a> · Gravel Floor 02, Leafy Grass, Concrete Floor 01, Asphalt 02, Rock Face 04 und Old Stone Wall 02.</p>
    <p>Geodaten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>, ODbL. Auszüge von <a href="https://download.geofabrik.de/europe/germany.html" target="_blank" rel="noopener">Geofabrik</a>. Für das Spiel gefiltert und vereinfacht.</p>
    <p>Die Streckenlimits stammen aus den Gleisdaten von OpenStreetMap vom 11.12.2026. Wie bei <a href="https://wiki.openstreetmap.org/wiki/DE:OpenRailwayMap/Tagging" target="_blank" rel="noopener">OpenRailwayMap</a> zählt die Fahrtrichtung. Bei Datenlücken schätzt das Spiel das Limit anhand benachbarter Werte, Kurven und Rampen. Signalabhängige und zeitweise Beschränkungen sind im Modell nicht enthalten.</p>
    <p>Stadt Karlsruhe, <a href="https://transparenz.karlsruhe.de/dataset/fachplane-baumkataster" target="_blank" rel="noopener">Fachpläne – Baumkataster</a>, <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener">dl-de/by-2-0</a>. Für die Nordstadt, die Innenstadt, die Albtalbahn und die Durlacher Allee in Durlach wurden Standorte entlang der Gleise ausgewählt und auf Dezimeter gerundet. Die Baumgrößen sind geschätzt.</p>
    <p>Datensatz „<a href="https://transparenz.karlsruhe.de/dataset/3d-gebaudemodell-der-stadt-karlsruhe" target="_blank" rel="noopener">3D Gebäudemodell der Stadt Karlsruhe</a>“, <a href="https://transparenz.karlsruhe.de/organization/47f81b28-f494-4bca-a36c-b636924ad0c3" target="_blank" rel="noopener">Stadt Karlsruhe</a>. Veröffentlicht unter <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Für die Darstellung entlang der Strecke ausgewählt, vereinfacht und mit simulierten Fassaden versehen.</p>
    <p><a href="https://opengeodata.lgl-bw.de/" target="_blank" rel="noopener">Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0</a><br>
    <a href="https://geoshop.rlp.de/opendata-geb3dlo.html" target="_blank" rel="noopener">©GeoBasis-DE / LVermGeoRP 2026, dl-de/by-2-0, http://www.lvermgeo.rlp.de [Daten bearbeitet]</a><br>
    Die LoD2-Gebäudemodelle sind an das Gelände im Spiel angepasst. Gefilterte und verkleinerte Luftbilder (DOP20) liefern die Bodenfarben rund um die Haltestellen. Die Höhenmodelle DGM1 und DOM1 liefern Geländehöhen und Abschnitte mit unterschiedlichen Bahnsteighöhen. Die Höhen sind örtlich geglättet und an die Gleise im Spiel angepasst. An drei kleinen Gewässern in Rheinland-Pfalz ist die Tiefe geschätzt. <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener">Datenlizenz Deutschland 2.0</a>.</p>
    <p>Höhen und Längen ausgewählter Bahnsteige stammen aus dem <a href="https://www.avg.info/fileadmin/user_upload/avg/Dateien/Geschaeftskunden/Infrastruktur/AVG_Stationen_Ausstattungsmerkmale_Stand_261013.pdf" target="_blank" rel="noopener">Stationsverzeichnis der AVG</a> vom 13.10.2026. Weitere Höhen und maximale Nutzlängen stammen von DB InfraGO aus der <a href="https://www.dbinfrago.com/web/bahnhoefe/leistungen/stationsnutzung/stationshalt/stationsausstattung" target="_blank" rel="noopener">Stationsausstattung</a> und dem <a href="https://geoviewer.deutschebahn.com/maps/#/context/ISR/275618" target="_blank" rel="noopener">Infrastrukturregister 2026</a>. Die Form der Bahnsteige folgt den Kartendaten. Bei geteilten oder nicht erfassten Kanten sind einzelne Höhen angenähert.</p>
    <p>Weitere Angaben zu Bahnsteiglängen aus <a href="https://www.nvbw.de/fileadmin/user_upload/service/open_data/haltestellen/SPNV/BFRK_Haltesteig.csv" target="_blank" rel="noopener">NVBW · MobiData BW · BFRK Haltesteig SPNV</a>. Stand August 2021, für den Simulator ausgewählt und zugeordnet. <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener">dl-de/by-2-0</a>.</p>
    <p>Relief und Landbedeckung sind gefiltert, umgerechnet und neu abgetastet. <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles</a>. Produced using Copernicus data and information funded by the European Union - EU-DEM layers.</p>
    <p>© <a href="https://doi.org/10.5281/zenodo.7254221" target="_blank" rel="noopener">ESA WorldCover project 2021</a> / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
    <button id="back">Zurück</button>`)
    $('licenseText').textContent=$('licenses').textContent
    $('back').onclick=help
  }
  function schedule(){openSchedule(api,show,close)}
  function project(){
    show('Info &amp; Kontakt',`<div class="project"><p>${introduction}</p>${projectDetails}
      <p>${independent}</p></div><button id="back">Zurück</button>`)
    $('back').onclick=pause
  }
  function report(){
    const {sim,world}=api
    show('Fehler hier melden',`<div class="report">
      <label for="description">Was stimmt an dieser Stelle nicht?</label>
      <textarea id="description" rows="3" placeholder="Zum Beispiel fehlt hier eine Weiche …"></textarea>
      <label for="reportText">Fahrtdaten</label>
      <textarea id="reportText" rows="5"></textarea>
      <p>Du kannst alle Angaben ändern. Erst im Mailprogramm sendest du den Bericht an <strong>${contact}</strong>.</p>
      <a class="compose" id="compose">E-Mail vorbereiten ${icon('arrow')}</a>
      <button id="copyReport">Bericht kopieren</button>
      <p role="status" id="copyStatus"></p></div><button id="back">Zurück</button>`)
    const field=$('reportText'),description=$('description'),status=$('copyStatus')
    field.value=tripReport(sim,modes[world.mode],world.train.model)
    const text=()=>[description.value,field.value].filter(Boolean).join('\n\n')
    function updateDraft(){
      $('compose').href=mailDraft(text())
      status.textContent=''
    }
    field.oninput=description.oninput=updateDraft
    updateDraft()
    $('copyReport').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(text())
        status.textContent='Bericht kopiert.'
      }catch{
        status.textContent='Bitte kopiere die Angaben aus den Textfeldern manuell.'
      }
    }
    $('back').onclick=pause
  }
  function pause(){
    const {sim}=api
    show('Fahrt pausiert',`<div class="trainLegend">${vehicleDrawing(api.world.train.model)}
      <span>${coupledVehicle(sim.service)?'2 × ':''}${api.world.train.model}</span><span>${sim.here.name}</span></div>
      <div class="pauseSummary"><strong class="badge" id="pauseLine" style="${paintStyle(sim.lineId)}"></strong>
      <div><b id="pauseTarget"></b><br><span>${sim.service.rail?'Gleisfahrt':sim.free?'Freie Fahrt':'Linienfahrt'} · ${meters(sim.travel)} · ${duration(sim.time)}</span></div></div>
      <button class="confirm" id="resume">${icon('play')} Weiterfahren</button>
      ${sim.scheduledEvent?`<button id="planPause">${icon('schedule')} Fahrplan</button>`:''}
      <button id="choose">${icon('map')} Netzplan und Linienwahl</button>
      <button id="visitPause">${icon('camera')} Station ansehen</button>
      <div class="menuGrid"><button id="auto">${icon('auto')} Autopilot ${sim.auto?'aus':'an'}</button>
      <button id="free">${icon('switch')} ${sim.free?'Zur Linienfahrt':'Freie Fahrt'}</button>
      <button id="settings">${icon('gear')} ${api.world.limits.mobile?'Grafik &amp; Betrieb':'Einstellungen'}</button>
      <button id="guide">${icon('help')} Steuerung</button></div>
      <button id="switchTrain" ${sim.v||api.world.walk||!['open','closed'].includes(sim.doorMode)?'disabled':''}>${icon('train')}${sim.service.sprint?'Zurück zum Linienfahrzeug':'Sprint 320 · Freie Fahrt'}</button>
      <button id="reset">${icon('reset')} Fahrt neu starten</button>
      <button id="news">${icon('clock')} Was ist neu?</button>
      <div class="support">
        <button id="report">${icon('pin')} Fehler hier melden</button>
        ${web?'<a id="info" href="/info" target="_blank" rel="noopener">Info &amp; Kontakt ↗</a>':
          `<button id="info">${icon('info')} Info &amp; Kontakt</button>`}
      </div>
      <button class="subtle" id="sources">Datenquellen · Stadt Karlsruhe · © OpenStreetMap</button>`)
    $('news').onclick=()=>openChangelog(show,pause)
    $('pauseLine').textContent=sim.lineId
    $('pauseTarget').textContent=sim.destination
    $('report').onclick=report
    if(!web)$('info').onclick=project
    if($('planPause'))$('planPause').onclick=schedule
    $('visitPause').onclick=()=>routes(false,true)
    $('resume').onclick=api.resume;$('choose').onclick=()=>routes()
    $('settings').onclick=settings;$('guide').onclick=help;$('sources').onclick=credits
    $('auto').onclick=api.auto
    $('free').onclick=()=>{if(sim.service.rail)routes(false,true,true);else{api.toggleFree();api.resume()}}
    $('switchTrain').onclick=()=>{api.resume();api.toggleSprint()}
    $('reset').onclick=()=>api.start(sim.service,sim.free)
  }
  function finish(){
    const sim=api.sim
    show('Ziel erreicht',`<div class="result"><strong>${sim.average}</strong><span>von 100 Punkten</span></div><p>${sim.here.name} · ${meters(sim.travel)} · ${duration(sim.time)}</p>
      <div class="stops">${sim.results.map(r=>`<div><div>${r.name}${r.planned==null?'':'<span class="stopDelay">'+punctuality(r.delay)+'</span>'}</div><span>${r.error.toFixed(1).replace('.',',')} m</span><b>${r.score}</b></div>`).join('')}</div>
      <button class="confirm" id="return">${icon('swap')} ${sim.here.loop?.length?'Rückfahrt über Wendeschleife':'Rückfahrt'}</button><button id="choose">Andere Strecke</button>`)
    $('return').onclick=()=>{
      const {service}=sim
      let back
      if(service.custom){
        const via=service.via.slice().reverse()
        const path=shortestPath(sim.here.id,service.ids[service.first],null,via)
        if(path.length<2)return routes(true)
        back=plannedService(path,via)
      }else back=makeService(returnPath(service.ids,service.key),service.key,0,!service.reverse,{},[],service.vehicle)
      api.start(back,sim.free,0,undefined,sim.here.loop,true)
    }
    $('choose').onclick=()=>routes()
    $('dismiss').hidden=true
  }
  return {pause,schedule,routes,settings,help,points,finish,clean}
}

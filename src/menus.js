import {preciseClock,punctuality} from './timetable.js'
import {label} from './simulation.js'
import {graphicsMenu,bindGraphics} from './graphics-menu.js'
import {switchPanel} from './switch-panel.js'
import {lineCatalogue,mountLines} from './line-picker.js'
import {paintStyle} from './line-colors.js'
import { $,icon,meters } from './ui.js'
import { fanSign,vehicleDrawing } from './wayfinding.js'
import { coupledVehicle } from './vehicle-layout.js'
import { network, lines, linePath, makeService, plannedService, shortestPath, viaLine, route } from './network.js'
import { returnPath } from './terminal-rails.js'
import {passages} from './calls.js'
import { mountMap } from './map.js'
import {stationName as name,departures} from './visits.js'
import {stationField,mountStationField} from './station-search.js'
import {visitMenu,visitFields,visitOptions} from './visit-menu.js'
const duration=s=>Math.floor(s/60)+' min '+String(Math.floor(s%60)).padStart(2,'0')+' s'
const quickStarts=[
  ['Bahnhofsvorplatz','2','k89',false,5],
  ['Bretten · Einfahrt','S4','de:08215:1550:1:1',false,1],
  ['Bretten Bf','S4','08215:1551',false,5],
  ['Mühlburger Tor','1','k7003',true,2],
  ['Gottesauer Platz','2','go',false,1],
  ['Stadtbahntunnel','1','du',false,0]
]

export function menus(api){
  const menu=$('menu')
  let map=null
  function clean(){map?.destroy();map=null;menu.onkeydown=null}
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
    const sim=api.sim
    let current=sim.service.key,reverse=sim.service.reverse
    let start=sim.here.id, goal=sim.service.ids.at(-1), path=sim.service.ids.slice(sim.current)
    if(sim.service.rail){
      const base=departures(start,current)[0]
      current=base.key;reverse=base.reverse;path=base.ids.slice(base.first);goal=path.at(-1)
    }
    if(start===goal){path=returnPath(sim.service.ids,current);goal=path.at(-1);reverse=!reverse}
    let picking='goal'
    const initial=lines.findIndex(l=>l.id===current)
    const free=normal?false:sim.free
    show('Netzplan',`${visitFields}<div class="planTop">
      <label for="lineSelect"><small>Linie und Richtung</small></label>
      <button id="lineSelect" aria-expanded="false" aria-controls="catalogue"></button>
      <button id="swap" title="Fahrtrichtung tauschen" aria-label="Fahrtrichtung tauschen">${icon('swap')}</button>
      </div>
      <div class="quick"><small>Direkt starten</small><div>${quickStarts.map(([label,code],i)=>`<button data-quick="${i}"><strong style="${paintStyle(code)}">${code}</strong><span>${label}</span>${icon('arrow')}</button>`).join('')}</div></div>
      <div id="mapPane"></div>${lineCatalogue}
      <div class="pair">
        <div class="endpoint"><label for="from"><small>Start</small></label>${stationField('from','fromList','Start','Start wählen')}</div>
        <div class="endpoint"><label for="to"><small>Ziel</small></label>${stationField('to','toList','Ziel','Ziel wählen')}</div>
      </div>
      ${visitOptions}<div id="tripSummary" role="status"></div>
      <div class="planFoot"><div class="segments" id="modeSelect"><button data-free="0">Linienfahrt</button><button data-free="1">Freie Fahrt</button><button data-free="2" id="railMode" hidden>Gleisfahrt</button></div>
      <button class="confirm" id="depart">Fahrt starten ${icon('arrow')}</button></div>`,true)
    let selectedFree=free,visit
    function chooseMode(f){
      selectedFree=!!f
      document.querySelectorAll('#modeSelect button').forEach(el=>{
        el.setAttribute('aria-pressed',String(+el.dataset.free===+f))
        el.onclick=()=>chooseMode(+el.dataset.free)
      })
      visit?.setRail(f===2)
      if(map&&!visit?.active)sync(false)
    }
    chooseMode(free)
    $('dismiss').insertAdjacentHTML('beforebegin',`<button id="visits">${icon('camera')}Station ansehen</button>`)
    visit=visitMenu(api,()=>map,sync,()=>selectedFree,chooseMode)
    $('visits').onclick=()=>{
      picker.close()
      if(visit.active)visit.close()
      else visit.show(start||sim.here.id)
    }
    menu.querySelectorAll('[data-quick]').forEach(button=>button.onclick=()=>{
      const [,line,id,back,mode]=quickStarts[+button.dataset.quick]
      const i=lines.findIndex(l=>l.id===line)
      const stops=linePath(lines[i],back)
      api.start(route(i,back,stops.indexOf(id)),selectedFree,mode)
    })
    let planning=custom||!!sim.service.custom
    let preset=planning?-1:initial
    // Both the profile and the start button must use the exact same
    // approach, especially when starting part-way along a scheduled trip.
    let prepared,preparedKey
    const tripKey=()=>[planning?'custom':current,reverse,...path].join('/')
    function selectedService(){
      const key=tripKey()
      if(key===preparedKey)return prepared
      let ids=path,first=0
      if(preset>=0){
        const full=linePath(lines[preset],reverse)
        const i=full.indexOf(start)
        if(i>=0 && path.every((id,j)=>full[i+j]===id) && full.at(-1)===goal){ids=full;first=i}
      }
      prepared=planning?plannedService(ids):makeService(ids,current,first,reverse)
      preparedKey=key
      return prepared
    }
    function selection(){
      const key=tripKey()+'/'+selectedFree
      const skip=selectedFree?[]:passages(path,planning?null:current)
      return {start,goal,path,skip,profile:path.length>1&&start!==goal?{key,service:selectedService,free:selectedFree}:undefined}
    }
    const picker=mountLines(i=>{
      preset=i
      if(i<0){
        compute();sync()
        $('from').focus()
        return
      }
      const l=lines[i]
      planning=false
      current=l.id;path=l.stops.slice();start=path[0];goal=path.at(-1);reverse=false
      sync()
    },row=>{
      const trail=row?.stops
      map?.update(trail?{start:trail[0],goal:trail.at(-1),path:trail,skip:selectedFree?[]:passages(trail,row.id),
        profile:{key:row.id+'/false/'+trail.join('/')+'/'+selectedFree,service:()=>route(row.i),free:selectedFree,preview:true}}:selection())
    })
    function sync(refreshInputs=true){
      if(refreshInputs){
        $('from').value=start?name(start):''
        $('to').value=goal?name(goal):''
      }
      picker.update(planning?-1:preset,goal&&name(goal))
      const valid=path.length>1&&start!==goal
      $('depart').disabled=!valid
      const service=valid&&selectedService()
      const length=valid&&service.end-service.stops[service.first].pos
      const selected=selection()
      $('tripSummary').textContent=valid ? ((path.length-selected.skip.length)+' Haltestellen · '+meters(length)+' · '+(picking==='goal'?'Ziel':'Start')+' auf der Karte wählen') : 'Bitte zwei verschiedene Haltestellen wählen.'
      if(service&&service.stops.at(-1).loop)$('tripSummary').textContent+=' · Wendeschleife am Ziel'
      $('from').parentElement.classList.toggle('picking',picking==='start')
      $('to').parentElement.classList.toggle('picking',picking==='goal')
      map?.update(selected)
    }
    function compute(){
      planning=true
      if(preset>=0 && start && goal && start!==goal){
        for(const back of [false,true]){
          const ids=linePath(lines[preset],back)
          const i=ids.indexOf(start),j=ids.indexOf(goal)
          if(i>=0&&j>i){
            reverse=back
            path=ids.slice(i,j+1)
            planning=false
            return
          }
        }
      }
      if(!start||!goal){path=[];return}
      path=shortestPath(start,goal)
      preset=-1
      if(path.length>1) current=viaLine(start,path[1]).key
      reverse=false
    }
    function onPick(id){
      if(visit.active){visit.select(id);return}
      if(picking==='start'){start=id;picking='goal'}
      else {goal=id;picking='start'}
      compute();sync()
    }
    map=mountMap($('mapPane'),network,{...selection(),onPick})
    for(const field of ['from','to']){
      const el=$(field)
      // Preserve the selected service while a station name is incomplete.
      // Cancelling an edit must restore the same variant and direction.
      let before
      function set(id){
        if(field==='from')start=id
        else goal=id
        if(id&&start&&goal)compute()
        else path=[]
        sync(false)
      }
      mountStationField(el,{
        focus(){
          before={current,reverse,start,goal,path,planning,preset}
          picking=field==='from'?'start':'goal'
          sync(false)
        },
        preview:set,
        pick(id){
          set(id)
          picking=field==='from'?'goal':'start'
          sync(false)
        },
        cancel(){
          ;({current,reverse,start,goal,path,planning,preset}=before)
          sync(false)
        }
      })
    }
    $('swap').onclick=()=>{
      ;[start,goal]=[goal,start]
      if(planning)compute()
      else {
        path=returnPath(path,current);reverse=!reverse
        if(path[0]!==start||path.at(-1)!==goal)compute()
      }
      sync()
    }
    $('depart').onclick=()=>{
      if(visit.active){visit.launch();return}
      if(path.length<2)return
      api.start(selectedService(),selectedFree)
    }
    sync()
    if(browse){
      visit.show(sim.here.id)
      if(sim.service.rail&&!normal&&!$('railMode').hidden)chooseMode(2)
    }
  }
  function points(){switchPanel(api,show)}
  function settings(){
    const {sim,world,sound}=api
    const group=(id,names,choice)=>`<div class="segments" id="${id}">${names.map((n,i)=>`<button aria-pressed="${choice===i}" data-index="${i}">${n}</button>`).join('')}</div>`
    show('Einstellungen',`${group('settingPages',['Fahrbetrieb','Grafik'],0)}
      <div class="settings" id="driveSettings"><small>Wetter</small>${group('light',[icon('sun')+' Tag',icon('moon')+' Nacht'],+sim.night)}
      ${group('weather',['Klar',icon('rain')+' Regen'],+sim.rain)}
      <small>Zeitfaktor</small>${group('rate',['1×','2×','4×','8×'],Math.log2(api.rate))}
      <small>Bremsassistent bei Linienfahrt</small>${group('assist',['Aus','An'],+sim.assist)}
      <small>Lokale Haltestellenansagen</small>${group('speech',['Aus','An'],+sound.announcements)}
      </div>${graphicsMenu()}<button class="confirm" id="apply">Weiterfahren</button>`)
    const bind=(id,change)=>$(id).querySelectorAll('button').forEach(button=>button.onclick=()=>{
      change(+button.dataset.index)
      $(id).querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n===button)))
    })
    bind('light',i=>sim.night=!!i);bind('weather',i=>sim.rain=!!i)
    bind('assist',i=>sim.assist=!!i);bind('speech',i=>sound.announcements=!!i)
    bind('rate',i=>api.time(2**i))
    const update=bindGraphics(world)
    bind('settingPages',i=>{
      $('driveSettings').hidden=i!==0
      $('picture').hidden=i!==1
      update()
    })
    $('apply').onclick=api.resume
  }
  function help(){
    const keys=[['W / S','Beschleunigen / bremsen'],['Leertaste','Notbremse'],['T','Türen am Bahnsteig bedienen'],['C / 1–6','Kamera wechseln · 6 für den Überblick'],['7','Bei offenen Türen aussteigen oder zum Zug zurückkehren'],['W A S D','Am Bahnsteig gehen, mit Umschalt schneller gehen'],['Maus','Ziehen zum Umsehen, Scrollen zum Zoomen, Doppelklick zum Zentrieren'],['G','Freie Fahrt ein- oder ausschalten'],['Q / E','Nächste Weiche umstellen'],['X','Im Stand wenden'],['Z','Im Stand zum Sprint 320 oder zurück wechseln'],['V','In freier Fahrt dauerhaft beschleunigen'],['A','Autopilot ein- oder ausschalten'],['R','Verpassten Halt korrigieren'],['B / M','Klingel / Ton umschalten'],['L / O','Netzplan / Station ansehen'],['I','Fahrplan der Linienfahrt'],['P','Pause'],['F / H','Vollbild / Anzeigen ausblenden'],['+ / −','Zeitfaktor ändern'],['N / J','Nacht / Regen umschalten']]
    show('Steuerung',`<p>Schließe mit T die Türen. Halte W zum Fahren. Halte bis zu 7 m vor oder hinter dem Haltepunkt und öffne mit T die Türen.</p>
     <p>Mit I öffnest du den Fahrplan. Die Uhr läuft auch am Bahnsteig. Bei jedem Fahrgasthalt zählt der Moment, in dem du die Türen freigibst. Früher ankommen kostet keine Punkte. Ab der fünften Sekunde Verspätung gibt es Abzug. Du kannst Zeit bis zum nächsten Halt wieder aufholen.</p>
     <p>Mit 2 sitzt du im Führerstand. D wechselt zur Nahansicht. Ziehe den linken Hebel zum Fahren nach oben und zum Bremsen nach unten. Beim Loslassen rollt die Bahn. Klicke oder tippe auf die Tasten am Pult. Der grüne Taster öffnet die Türen, der rote daneben schließt sie.</p>
     <p>In der freien Fahrt stellst du mit Q oder E die nächste Weiche. Klicke oben auf das Weichensymbol für eine Vorschau. Die Eingabetaste übernimmt die Wahl. Esc verwirft sie. Mit Z wechselst du im Stand zum Sprint 320. Der kurze Zug fährt bis zu 320 km/h. Die Linienfahrzeuge erreichen im Spiel bis zu 160 km/h.</p>
     <p>Das runde Schild zeigt das Streckenlimit. Ein gelber Rand mit ≈ markiert eine Schätzung. Der Pfeil darüber kündigt das nächste Limit an. Der Bremsassistent und der Autopilot bremsen vor niedrigeren Limits. In der Linienfahrt fährt dein Zug höchstens 80 km/h. In der freien Fahrt kannst du das Limit manuell überschreiten.</p>
     <p>Mit L öffnest du den Netzplan. Unter „Höhenprofil“ siehst du die Steigungen. Der Autopilot folgt in der Linienfahrt den vorgesehenen Halten. Die freie Fahrt zeigt auch Stationen an, die Eilzüge durchfahren.</p>
     <p>Öffne mit O eine Regionalstation und wähle „Gleisfahrt“. Stelle die Richtung und das Startgleis ein. Mit Q oder E wählst du den nächsten Gleisweg. Am Ende des kartierten Gleises hält der Zug. Mit X wechselst du den Führerstand.</p>
     <div class="keyTable">${keys.map(([k,v])=>`<kbd>${k}</kbd><span>${v}</span>`).join('')}</div>
     <button id="credits">Datenquellen & Hinweise</button><button id="back">Zurück</button>`)
    $('back').onclick=pause;$('credits').onclick=credits
  }
  function credits(){
    show('Datenquellen',`<p>Privater Fahrsimulator. Die Halte und Fahrwege basieren auf offenen Daten. Das Spiel vereinfacht Gleise, Weichen, Zugtypen, Stationen und Fahrzeiten. Die angezeigten Werte gelten nur im Spiel.</p>
    <details><summary>Lizenztexte für Code und Schriften</summary>
    <p>Der Simulatorcode, Three.js und fflate stehen unter der MIT-Lizenz. Für Inter und Barlow Condensed gilt die SIL Open Font License 1.1. Die Datenquellen haben eigene Bedingungen.</p>
    <pre id="licenseText"></pre></details>
    <p>Linienfolgen, Haltestellen und Abfahrtstafeln aus <a href="https://www.kvv.de/fahrplan/fahrplaene/open-data.html" target="_blank" rel="noopener">KVV GTFS</a> vom 11.12.2026 (CC0). Das Netz enthält ausgewählte Linienvarianten von VBK und AVG. Die S4 und S5 bedienen je nach Fahrt den Nahverkehrshalt Durlach Bahnhof oder den Bahnhof Karlsruhe-Durlach.</p>
    <p>Die Lichtsignale stehen an kartierten Orten. Ihre Anzeigen folgen vereinfacht dem gewählten Fahrweg. Alle Abfahrten und Fahrzeuge sind lokal simuliert. Es gibt keine Verbindung zu Echtzeitdaten.</p>
    <p>Als Vorlagen dienen der <a href="https://www.avg.info/fileadmin/user_upload/kvv/Dateien/Fahrplaene_Netzplaene/Umgebungsplaene/KVV-Umgebungsplan_Karlsruhe-Hauptbahnhof-Vorplatz.pdf" target="_blank" rel="noopener">KVV-Plan für den Bahnhofsvorplatz</a>, die <a href="https://www.vbk.info/service/die-kombiloesung/stadtbahntunnel.html" target="_blank" rel="noopener">VBK-Tunnelstationen</a> und der <a href="https://www.avg.info/index.php?id=1791" target="_blank" rel="noopener">AVG-Fahrzeugtyp ET 2010</a>.</p>
    <p>Bodentexturen von <a href="https://polyhaven.com/en/license" target="_blank" rel="noopener">Poly Haven (CC0)</a> · Gravel Floor 02, Leafy Grass, Concrete Floor 01, Asphalt 02, Rock Face 04 und Old Stone Wall 02.</p>
    <p>Geodaten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>, ODbL. Auszüge von <a href="https://download.geofabrik.de/europe/germany.html" target="_blank" rel="noopener">Geofabrik</a>. Für das Spiel gefiltert und vereinfacht.</p>
    <p>Die Streckenlimits stammen aus den Gleisdaten von OpenStreetMap vom 11.12.2026. Wie bei <a href="https://wiki.openstreetmap.org/wiki/DE:OpenRailwayMap/Tagging" target="_blank" rel="noopener">OpenRailwayMap</a> zählt die Fahrtrichtung. Bei Datenlücken schätzt das Spiel das Limit anhand benachbarter Werte, Kurven und Rampen. Signalabhängige und zeitweise Beschränkungen sind im Modell nicht enthalten.</p>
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
  function schedule(){
    const {sim}=api,active=sim.scheduledEvent
    if(!active)return
    const clock=time=>time==null?'–':preciseClock(time+sim.timetableOffset)
    const rows=sim.schedule.filter(Boolean).map(row=>{
      const {stop,arrival,departure,actual}=row
      const delay=actual-arrival
      const result=actual==null?'–':clock(actual)+'<strong class="'+(delay>4?'late':'early')+'">'+punctuality(delay)+'</strong>'
      return `<tr ${row===active?'aria-current="step"':''}>
        <th scope="row">${label(stop)}${stop.technical?'<small>Betriebshalt</small>':''}</th>
        <td>${clock(arrival)}</td><td>${clock(departure)}</td><td>${result}</td></tr>`
    }).join('')
    show('Fahrplan',`<div class="pauseSummary">
      <strong class="badge" style="${paintStyle(sim.service.id)}">${sim.service.id}</strong>
      <div><b>${sim.service.destination}</b><span>Spielzeit ${clock(sim.time)} · pausiert</span></div></div>
      <div class="planScroll" tabindex="0">
        <table aria-label="Fahrplan der Linienfahrt"><thead><tr><th>Halt</th><th>Ankunft</th><th>Abfahrt</th><th>Ist-Ankunft</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
      <p>Die Zeiten gelten im Spiel. Für die Ankunft zählt die Türfreigabe. Früh ankommen ist okay. Ab 5 Sekunden Verspätung verlierst du Punkte.</p>
      <button class="confirm" id="planResume">${icon('play')} Weiterfahren</button>`)
    menu.classList.add('schedule')
    const scroll=menu.querySelector('.planScroll'),current=scroll.querySelector('[aria-current]')
    scroll.scrollTop=current.offsetTop-(scroll.clientHeight-current.offsetHeight)/2
    $('planResume').onclick=close
    menu.onkeydown=e=>{
      if(e.code==='KeyI'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
        e.stopPropagation()
        close()
      }
    }
  }
  function pause(){
    const {sim}=api
    show('Fahrt pausiert',`<div class="trainLegend">${vehicleDrawing(api.world.train.model)}
      <span>${coupledVehicle(sim.service)?'2 × ':''}${api.world.train.model}</span><span>${sim.here.name}</span></div>
      <div class="pauseSummary"><strong class="badge" style="${paintStyle(sim.service.id)}">${sim.service.id}</strong>
      <div><b>${sim.service.destination}</b><br><span>${sim.service.rail?'Gleisfahrt':sim.free?'Freie Fahrt':'Linienfahrt'} · ${meters(sim.travel)} · ${duration(sim.time)}</span></div></div>
      <button class="confirm" id="resume">${icon('play')} Weiterfahren</button>
      ${sim.scheduledEvent?`<button id="planPause">${icon('schedule')} Fahrplan</button>`:''}
      <button id="choose">${icon('map')} Netzplan und Linienwahl</button>
      <button id="visitPause">${icon('camera')} Station ansehen</button>
      <div class="menuGrid"><button id="auto">${icon('auto')} Autopilot ${sim.auto?'aus':'an'}</button>
      <button id="free">${icon('switch')} ${sim.free?'Zur Linienfahrt':'Freie Fahrt'}</button>
      <button id="settings">${icon('gear')} Einstellungen</button>
      <button id="guide">${icon('help')} Steuerung</button></div>
      <button id="switchTrain" ${sim.v||api.world.walk||!['open','closed'].includes(sim.doorMode)?'disabled':''}>${icon('train')}${sim.service.sprint?'Zurück zum Linienfahrzeug':'Sprint 320 · Freie Fahrt'}</button>
      <button id="reset">${icon('reset')} Fahrt neu starten</button>
      <button class="subtle" id="sources">Datenquellen · Stadt Karlsruhe · © OpenStreetMap</button>`)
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
    $('return').onclick=()=>api.start(sim.service.custom?
      plannedService(shortestPath(sim.here.id,sim.service.ids[sim.service.first])):
      makeService(returnPath(sim.service.ids,sim.service.key),sim.service.key,0,!sim.service.reverse),sim.free,0,undefined,sim.here.loop)
    $('choose').onclick=()=>routes()
    $('dismiss').hidden=true
  }
  return {pause,schedule,routes,settings,help,points,finish,clean}
}

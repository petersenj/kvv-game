# Am Simulator mitarbeiten

## Einen Fehler eingrenzen

Beschreibe zuerst, wie du den Fehler auslösen kannst. Bei einer Fahrt helfen Linie, Richtung, Halt, Gleis, Fahrmodus und Kamera. Vergleiche bei Weichen und Türen auch die Gegenrichtung. Bei Grafikfehlern ergänze Browser, Bildschirmgröße, Tageszeit und Wetter.

Für eine Testfahrt kannst du die Parameter direkt an die lokale HTML-Datei anhängen.

```text
index.html#linie=S4&start=08215:1551&kamera=6
```

Damit startest du in Bretten am Bahnhof in der Übersicht. Ergänze `&zurueck` für die Gegenrichtung, `&frei` für die freie Fahrt oder `&sprint` für den Schnellzug. Die Schlüssel für Linien und Halte stehen in [src/data/network-data.json](src/data/network-data.json).

## Eine Änderung testen

1. Richte Node.js mit der Version aus [`.nvmrc`](.nvmrc) ein und führe im Projektordner `npm ci` aus.
2. Installiere für die Browsertests einmalig `npx playwright install chromium`.
3. Lege für die Änderung einen eigenen Branch an. Bei einem Fehler ergänze möglichst einen Test, der ihn vor der Korrektur zeigt.
4. Starte `npm run dev` und öffne `dist/inspect/index.html`. Warte nach dem Speichern auf die Build-Ausgabe. Lade dann die Seite neu. Mit **Strg+C** beendest du die Beobachtung.
5. Führe die passenden Tests aus. Für Ansagen reicht zunächst `node --test tests/announcements.test.mjs`.
6. Starte vor dem Pull Request `npm run check`. Die Tests laufen lokal. Der vollständige Durchlauf kann mit Softwaregrafik mehrere Minuten dauern.

Die Diagnosefassung stellt in der Browserkonsole `window.inspectSimulation` bereit. Mit `inspectSimulation.sim.here` siehst du den aktuellen Halt und mit `inspectSimulation.sim.next` das nächste Ziel. Die normalen Builds enthalten diesen Zugang nicht.

In der Diagnosefassung öffnet **K** eine Draufsicht auf die Umgebung des Zuges. Ziehen oder WASD verschiebt die Kamera, Umschalt + Ziehen dreht und neigt sie, das Mausrad zoomt. Ein Doppelklick richtet sie wieder nach Norden aus. Ein Klick zeigt die Koordinaten und schreibt einen OSM-Link in die Browserkonsole. Die Ansicht steht in der Adresse und bleibt beim Neuladen erhalten. `dist/inspect/index.html#oben=4870,395,130` zeigt zum Beispiel den Durlacher Stachus aus 130 m Höhe.

## Wo gehört die Änderung hin?

Die [Spielschleife](src/main.js) verarbeitet Eingaben und aktualisiert die Simulation. Die 3D-Szene und die Bedienoberfläche lesen danach den neuen Zustand. Für eine Änderung am Fahrverhalten kannst du die Simulation direkt in Node.js testen. Eine Beispielfahrt mit Halten und Bewertung findest du in [driver-plan.test.mjs](tests/driver-plan.test.mjs).

| Bereich | Einstieg |
| --- | --- |
| Tastatur, Spielschleife, Startparameter | [main.js](src/main.js) |
| Fahrphysik, Türen, Autopilot | [Simulation](src/simulation/simulation.js), [Türen](src/simulation/boarding.js), [Tempolimits](src/simulation/speeds.js) |
| Fahrplan und Pünktlichkeit | [Spielzeiten und Bewertung](src/simulation/driver-plan.js), [KVV-Abfahrtstafeln](src/simulation/timetable.js), [Fahrplanfenster](src/ui/schedule-menu.js) |
| Linien und Fahrwege | [Linien](src/network/network.js), [Routenplanung](src/network/trip-plan.js) |
| Streckengeometrie und sichtbare Gleise | [Koordinaten und Höhen](src/track/track.js), [Trassierung](src/track/alignment.js), [3D-Modell](src/track/track-mesh.js) |
| Weichen und Gleiswahl | [switch-choices.js](src/network/switch-choices.js), [rail-drive.js](src/network/rail-drive.js) |
| Haltestellen | [Straßenbahn](src/stations/tram/), [Tunnel](src/stations/tunnel/), [Regionalbahn](src/stations/regional/), [Karlsruher Hauptbahnhof](src/stations/hbf/) |
| Bahnsteige und Ausstiegsseite | [Haltestellenprofil](src/stations/tram/station-profile.js), [Bahnsteigkanten](src/stations/regional/regional-platforms-data.js) |
| Fahrzeuge und Fahrgäste | [Zugmodell](src/vehicles/train.js), [Führerstand](src/vehicles/cab/), [Sprint](src/vehicles/sprint/), [Fahrgäste](src/passengers/) |
| 3D-Szene und Umgebung | [Szene](src/world/world.js), [Gebäude und Landschaft](src/world/landscape.js), [Gelände](src/world/terrain/), [Straßenverkehr](src/world/traffic/) |
| Grafik und Beleuchtung | [Geometrie](src/rendering/geometry.js), [Materialien](src/rendering/materials.js), [Kameraeffekte](src/rendering/lens.js) |
| Anzeigen, Dialoge und Karte | [Fahranzeigen](src/ui/ui.js), [Dialoge](src/ui/menus.js), [Linienwahl](src/ui/route-menu.js), [Karte](src/ui/map/), [CSS](src/styles/) |
| Aufbereitete Geodaten und Texturen | [Datensätze](src/data/), [Bodentexturen](src/textures/), [Daten entpacken](src/shared/packed-data.js) |
| Öffentliche Einstiege und Nachladen | [starts.js](web/starts.js), [boot.js](web/boot.js), [regions.js](web/regions.js) |
| Builds und Imports | [build.mjs](build.mjs), [build-web.mjs](scripts/build-web.mjs), [Datenwerkzeuge](scripts/README.md) |

Importiere gemeinsam genutzte Funktionen direkt aus ihrem Modul. Für `clamp` und `smooth` ist das zum Beispiel [shared/math.js](src/shared/math.js). Der [Importtest](tests/module-graph.test.mjs) meldet zirkuläre Abhängigkeiten mit der vollständigen Kette.

Ändere das CSS für eine Anzeige in der passenden Datei unter [src/styles](src/styles/). Die Funktion `styles()` in [build-common.mjs](scripts/build-common.mjs) legt die Reihenfolge fest. Trage dort auch neue CSS-Dateien ein, damit beide Builds sie übernehmen.

## Prüfungen einzeln ausführen

TypeScript prüft die JavaScript-Module aus [tsconfig.json](tsconfig.json) und ihre Importe, ohne Dateien zu erzeugen. Nutze für neue Module JSDoc mit den gemeinsamen Typen `Stop`, `Leg`, `Service` und `Track` aus [src/types.d.ts](src/types.d.ts). Ergänze das Modul unter `include`, wenn es noch nicht erfasst ist.

| Befehl | Was wird geprüft? |
| --- | --- |
| `npm run typecheck` | Typen der ausgewählten JavaScript-Module |
| `npm test` | Alle Dateien nach dem Muster `tests/*.test.mjs` |
| `npm run check:core` | Typprüfung, Tests, beide Builds und Datenprüfungen vor den Browserfahrten |
| `npm run check:speeds` | Limits und Datenabdeckung in beiden Richtungen |
| `npm run check:terrain` | Geländehöhen, Streckenabdeckung, Dächer und Freigabe der 3D-Ressourcen |
| `npm run check:build` | Lizenztexte, Dateiliste, Verweise und Prüfsummen beider Builds |
| `npm run check:districts` | Vergleich der Web-Kacheln mit den Quelldaten und Nachladen während der Fahrt |
| `npm run test:browser` | Die einzelne HTML-Datei in einem leeren Ordner, inklusive Fahren und Touch-Steuerung |
| `npm run test:web` | Alle vier Web-Einstiege mit lokal abgefangenen Anfragen |
| `npm run test:mobile` | Hochformat, abgebrochener Kartenabruf und Wiederholen |

Erzeuge vor den einzelnen Build- und Browsertests die aktuellen Dateien mit `npm run build`. Ohne Gruppenauswahl laufen die Tests eines Befehls nacheinander.

GitHub Actions startet alle Browsergruppen parallel. Jede Gruppe baut die benötigte Spielfassung aus demselben Commit. Der Build-Job prüft die Downloads und das Cloudflare-Paket. Warte vor der Verwendung der Downloads auf den erfolgreichen Abschluss von **Build und Tests**.

Um eine einzelne Gruppe in einer POSIX-Shell zu wiederholen, übernimm den Namen aus dem GitHub-Job. Für die Bremsprobe nutze `CI=1 KVV_BROWSER_GROUP=drive npm run test:browser`. Für den abgebrochenen Kartenabruf nutze `CI=1 KVV_BROWSER_GROUP=home npm run test:mobile`.

Mit `CI=1` nutzt Chromium Softwaregrafik. Am Desktop bleibt die Fenstergröße gleich und die Pixeldichte halbiert sich. Die meisten Desktop-Gruppen nutzen das Grafikprofil **Sparsam**. Der erste Offline-Start, die Grafikeinstellungen und die direkten Web-Einstiege behalten das Standardprofil. Die Offline-Touchtests simulieren ein Gerät mit 2 GB Arbeitsspeicher. Touch-Tests und Aufnahmen behalten ihre Auflösung.

Für die Python-Prüfung in GitHub Actions gibt es eine [separate Anleitung](scripts/README.md). Sie ist vor allem bei Änderungen an Strecken und Importen relevant.

## Einen Ort im Spiel aufnehmen

1. Baue einmal mit `npm run build:inspect`.
2. Starte `node tests/look.mjs "S4,08215:1551,0,5"`. Das Skript schreibt eine echte Spielaufnahme nach `dist/captures/`.
3. Für die automatisierte Prüfung mehrerer Halte nutze zum Beispiel `node tests/stations.mjs du k89 08215:1551`. Das Skript meldet den Ausgabeordner am Ende.

Das Aufnahme-Skript erwartet Linie, Haltestellen-ID, Abstand in Metern und Kamera. Die Kameras beginnen im Skript bei **0** und im Startlink bei **1**. Die beiden Bretten-Beispiele zeigen deshalb dieselbe Perspektive.

## Pull Request vorbereiten

Beschreibe die Änderung, die Testfahrt und die ausgeführten Prüfungen. Bei sichtbaren Änderungen hilft eine Aufnahme aus dem Simulator.

Reiche eigenen Code unter der [MIT-Lizenz](LICENSE) ein. Ergänze für neue Inhalte Dritter die Quelle und die Lizenz in der [README](README.md#lizenz-und-datenquellen) und im [Spiel](src/ui/menus.js). Bei Änderungen an Geodaten gehören auch Stand, Importbefehl und die betroffenen aufbereiteten Dateien in den Pull Request.

Halte den Umfang klein. Lasse lokale Bilder, Rohdaten, Zugangsdaten, `dist/`, `index.html` und `node_modules/` außerhalb des Commits. Die acht Ladebilder unter `web/captures/` und die verwendeten Kartendateien unter `src/` gehören zum Build.

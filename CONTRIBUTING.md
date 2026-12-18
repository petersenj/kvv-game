# Am Simulator mitarbeiten

## Einen Fehler eingrenzen

Beschreibe zuerst, wie du den Fehler auslösen kannst. Bei einer Fahrt helfen Linie, Richtung, Halt, Gleis, Fahrmodus und Kamera. Vergleiche bei Weichen und Türen auch die Gegenrichtung. Bei Grafikfehlern ergänze Browser, Bildschirmgröße, Tageszeit und Wetter.

Für eine Testfahrt kannst du die Parameter direkt an die lokale HTML-Datei anhängen.

```text
index.html#linie=S4&start=08215:1551&kamera=6
```

Damit startest du in Bretten am Bahnhof in der Übersicht. Ergänze `&zurueck` für die Gegenrichtung, `&frei` für die freie Fahrt oder `&sprint` für den Schnellzug. Die Schlüssel für Linien und Halte stehen in [src/network-data.json](src/network-data.json).

## Eine Änderung testen

1. Richte Node.js mit der Version aus [`.nvmrc`](.nvmrc) ein und führe im Projektordner `npm ci` aus.
2. Installiere für die Browsertests einmalig `npx playwright install chromium`.
3. Lege für die Änderung einen eigenen Branch an. Bei einem Fehler ergänze möglichst einen Test, der ihn vor der Korrektur zeigt.
4. Starte `npm run dev` und öffne `dist/inspect/index.html`. Warte nach dem Speichern auf die Build-Ausgabe. Lade dann die Seite neu. Mit **Strg+C** beendest du die Beobachtung.
5. Führe die passenden Tests aus. Für Ansagen reicht zunächst `node --test tests/announcements.test.mjs`.
6. Starte vor dem Pull Request `npm run check`. Die Tests laufen lokal. Der vollständige Durchlauf kann mit Softwaregrafik mehrere Minuten dauern.

Die Diagnosefassung stellt in der Browserkonsole `window.inspectSimulation` bereit. Mit `inspectSimulation.sim.here` siehst du den aktuellen Halt und mit `inspectSimulation.sim.next` das nächste Ziel. Die normalen Builds enthalten diesen Zugang nicht.

## Wo gehört die Änderung hin?

| Bereich | Einstieg |
| --- | --- |
| Tastatur, Spielschleife, Startparameter | [main.js](src/main.js) |
| Fahrphysik, Türen, Autopilot | [simulation.js](src/simulation.js), [speeds.js](src/speeds.js) |
| Linien und Fahrwege | [network.js](src/network.js), [alignment.js](src/alignment.js) |
| Weichen und Gleiswahl | [switch-choices.js](src/switch-choices.js), [rail-drive.js](src/rail-drive.js) |
| Bahnsteige und Ausstiegsseite | [regional-platforms-data.js](src/regional-platforms-data.js), [platform-profile.js](src/platform-profile.js) |
| 3D-Szene und Umgebung | [world.js](src/world.js), [landscape.js](src/landscape.js), [terrain.js](src/terrain.js) |
| Bedienfeld, Dialoge und Karte | [ui.js](src/ui.js), [menus.js](src/menus.js), [map.js](src/map.js), [styles.css](src/styles.css) |
| Öffentliche Einstiege und Nachladen | [starts.js](web/starts.js), [boot.js](web/boot.js), [regions.js](web/regions.js) |
| Builds und Imports | [build.mjs](build.mjs), [build-web.mjs](scripts/build-web.mjs), [Datenwerkzeuge](scripts/README.md) |

## Prüfungen einzeln ausführen

| Befehl | Was wird geprüft? |
| --- | --- |
| `npm test` | Alle Dateien nach dem Muster `tests/*.test.mjs` |
| `npm run check:core` | Tests, beide Builds und Datenprüfungen vor den Browserfahrten |
| `npm run check:speeds` | Limits und Datenabdeckung in beiden Richtungen |
| `npm run check:terrain` | Geländehöhen, Streckenabdeckung, Dächer und Freigabe der 3D-Ressourcen |
| `npm run check:build` | Lizenztexte, Dateiliste, Verweise und Prüfsummen beider Builds |
| `npm run check:districts` | Vergleich der Web-Kacheln mit den Quelldaten und Nachladen während der Fahrt |
| `npm run test:browser` | Die einzelne HTML-Datei in einem leeren Ordner, inklusive Fahren und Touch-Steuerung |
| `npm run test:web` | Alle vier Web-Einstiege mit lokal abgefangenen Anfragen |
| `npm run test:mobile` | Hochformat, abgebrochener Kartenabruf und Wiederholen |

Erzeuge vor den einzelnen Build- und Browsertests die aktuellen Dateien mit `npm run build`. Mit `CI=1 npm run test:browser` verwendest du in einer POSIX-Shell dieselbe Softwaregrafik wie GitHub Actions. Der Desktop-Test rendert mit halber Pixeldichte bei unveränderter Fenstergröße. Touch-Tests und Aufnahmen behalten ihre Auflösung.

Für die Python-Prüfung in GitHub Actions gibt es eine [separate Anleitung](scripts/README.md). Sie ist vor allem bei Änderungen an Strecken und Importen relevant.

## Einen Ort im Spiel aufnehmen

1. Baue einmal mit `npm run build:inspect`.
2. Starte `node tests/look.mjs "S4,08215:1551,0,5"`. Das Skript schreibt eine echte Spielaufnahme nach `dist/captures/`.
3. Für die automatisierte Prüfung mehrerer Halte nutze zum Beispiel `node tests/stations.mjs du k89 08215:1551`. Das Skript meldet den Ausgabeordner am Ende.

Das Aufnahme-Skript erwartet Linie, Haltestellen-ID, Abstand in Metern und Kamera. Die Kameras beginnen im Skript bei **0** und im Startlink bei **1**. Die beiden Bretten-Beispiele zeigen deshalb dieselbe Perspektive.

## Pull Request vorbereiten

Beschreibe die Änderung, die Testfahrt und die ausgeführten Prüfungen. Bei sichtbaren Änderungen hilft eine Aufnahme aus dem Simulator.

Reiche eigenen Code unter der [MIT-Lizenz](LICENSE) ein. Ergänze für neue Inhalte Dritter die Quelle und die Lizenz in der [README](README.md#lizenz-und-datenquellen) und im [Spiel](src/menus.js). Bei Änderungen an Geodaten gehören auch Stand, Importbefehl und die betroffenen aufbereiteten Dateien in den Pull Request.

Halte den Umfang klein. Lasse lokale Bilder, Rohdaten, Zugangsdaten, `dist/`, `index.html` und `node_modules/` außerhalb des Commits. Die acht Ladebilder unter `web/captures/` und die verwendeten Kartendateien unter `src/` gehören zum Build.

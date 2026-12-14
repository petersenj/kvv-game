# Stadtbahn Karlsruhe

Fahre mit der S4 über die Brücke nach Bretten, wechsle am Hauptbahnhof den Führerstand oder erkunde den Karlsruher Stadtbahntunnel. Der private 3D-Simulator läuft im Browser und enthält 76 Linienvarianten von VBK und AVG.

[Linienfahrt starten](https://kvv.tin.codes/) · [Bretten Bahnhof](https://kvv.tin.codes/bretten) · [Bahnhofsvorplatz](https://kvv.tin.codes/hbf) · [Sprint 320](https://kvv.tin.codes/sprint)

![Spielaufnahme der Linie 2 auf dem Karlsruher Bahnhofsvorplatz](web/captures/02-bahnhofsvorplatz.jpg)

## Lokal spielen

Du brauchst Node.js und npm. Die getestete Node-Version steht in [`.nvmrc`](.nvmrc). Mit nvm kannst du sie im Projektordner über `nvm install` auswählen.

1. Installiere die Abhängigkeiten mit `npm ci`.
2. Baue das Spiel mit `npm run build`.
3. Öffne die erzeugte `index.html` im Projektordner in einem Browser mit WebGL 2.

Die Datei enthält Spiel, Schriften und Karten. Du kannst sie einzeln kopieren und offline öffnen. Für den Build liegen die aufbereiteten Daten bereits im Projekt. Du brauchst weder GIS-Werkzeuge noch Zugangsdaten.

| Taste | Funktion |
| --- | --- |
| **T** | Türen schließen oder öffnen |
| **W** / **S** | Beschleunigen oder bremsen |
| **G** | Zwischen Linienfahrt und freier Fahrt wechseln |
| **Q** / **E** | In der freien Fahrt die nächste Weiche stellen |
| **L** / **O** | Netzplan oder Gleiswahl öffnen |
| **C** | Kamera wechseln |
| **Esc** | Pausenmenü mit Hilfe und Datenquellen öffnen |

## Entwickeln

Mit `npm run dev` erzeugst du die Diagnosefassung. Öffne `dist/inspect/index.html`. Sobald du eine Datei in `src/` speicherst, baut das Skript die Seite neu. Lade sie danach im Browser neu.

| Befehl | Ergebnis |
| --- | --- |
| `npm run build:offline` | Eine eigenständige `index.html` im Projektordner |
| `npm run build:web` | Statische Website in `dist/web/` mit vier Einstiegen und nachladbaren Kartendaten |
| `npm run build` | Beide Spielfassungen |
| `npm run build:inspect` | Einmaliger Build mit `window.inspectSimulation` in `dist/inspect/` |
| `npm test` | Tests für Simulation, Darstellung, Strecken und Build-Skripte |
| `npm run check` | Tests, beide Builds, Datenprüfungen und lokale Browserfahrten |

Installiere vor dem ersten Browserdurchlauf mit `npx playwright install chromium` den zum Lockfile passenden Browser. Unter Linux kann `npx playwright install --with-deps chromium` zusätzlich die Systembibliotheken installieren. Die Browsertests lesen lokale Dateien. Du brauchst keinen Webserver.

## Mitmachen

Die [Anleitung für Mitwirkende](CONTRIBUTING.md) zeigt den Einstieg in den Code, eine reproduzierbare Testfahrt und die Prüfungen für Pull Requests. Die [Geodaten-Anleitung](scripts/README.md) beschreibt die optionalen Python-Werkzeuge. Informationen zu Ladebildern, Webtests und Veröffentlichung stehen in der [Web-Dokumentation](web/README.md).

Der [GitHub-Actions-Workflow](.github/workflows/ci.yml) prüft Pull Requests und Pushes auf `main` und `master`. Er lässt sich auch manuell starten. Erfolgreiche Prüfungen stellen **stadtbahn-offline** und **stadtbahn-web** sieben Tage lang als separate Downloads bereit.

Nach einem erfolgreichen Push auf `main` im Originalprojekt veröffentlicht Cloudflare die Webfassung automatisch auf [kvv.tin.codes](https://kvv.tin.codes/). GitHub Actions vergleicht anschließend die Website mit dem geprüften Build. [Aktuellen Lauf ansehen](https://github.com/tinsever/kvv-game/actions/workflows/ci.yml).

## Daten und Rechte

Das Spiel verwendet unter anderem KVV-Fahrplandaten, Geodaten © OpenStreetMap-Mitwirkende, das 3D-Gebäudemodell der Stadt Karlsruhe und Höhenmodelle der Landesvermessung. Die Quellen und Bearbeitungshinweise findest du im Spiel unter **Pause → Datenquellen** und in [`src/menus.js`](src/menus.js). Fahrzeiten, Fahrzeuge, Signale und Teile der Umgebung sind simuliert.

Für den eigenen Programmcode ist noch keine Open-Source-Lizenz festgelegt. Die Hinweise zu den Kartendaten, Schriften und Bibliotheken bleiben in beiden Builds enthalten.

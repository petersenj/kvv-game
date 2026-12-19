# Stadtbahn Karlsruhe im Browser

Die Onlinefassung läuft auf [kvv.tin.codes](https://kvv.tin.codes/). Für die Offlinefassung reicht die einzelne Datei `index.html` im Projektordner. Die Webfassung hat denselben Simulator und lädt die Umgebung während der Fahrt in Abschnitten nach.

| Start | Fahrzeug und Ort |
| --- | --- |
| [Linienfahrt](https://kvv.tin.codes/) | Linie 1 am Durlacher Tor |
| [Sprint 320](https://kvv.tin.codes/sprint) | Freie Fahrt mit dem kurzen Zug ab Bretten-Rinklingen |
| [Bretten](https://kvv.tin.codes/bretten) | S4 am Bahnhof in Bretten |
| [Hauptbahnhof](https://kvv.tin.codes/hbf) | Linie 2 auf dem Bahnhofsvorplatz in Karlsruhe |

Die Seite [Info & Kontakt](https://kvv.tin.codes/info) ist ohne JavaScript und WebGL lesbar. Unter **Pause → Fehler hier melden** kannst du deine Beobachtung und die Fahrtdaten bearbeiten. Kopiere den Bericht oder öffne ihn als Entwurf im Mailprogramm. Das Spiel verschickt keine Nachrichten.

Mit **T** schließt du die Türen. Halte **W** zum Fahren oder **S** zum Bremsen. **G** schaltet die freie Fahrt um. **Z** wechselt im Stand zum Sprint. In der freien Fahrt startet **V** die Dauerfahrt und schließt offene Türen. **Q** und **E** stellen die nächste Weiche. Mit **L** öffnest du den Netzplan und mit **O** die Gleiswahl.

## Streckenlimits

Das Schild zeigt das Limit am Zugkopf. Ein Pfeil kündigt das nächste Limit mit der Entfernung an. Ein gelber Rand und **≈** markieren eine Schätzung. In der Linienfahrt erreichen die Fahrzeuge bis zu 80 km/h. Der Bremsassistent und der Autopilot berücksichtigen niedrigere Limits schon vor dem Wechsel. In der freien Fahrt kannst du mit **W** oder **V** schneller fahren.

Die Simulation verwendet die statischen Geschwindigkeitsangaben der Gleise aus [OpenStreetMap](https://www.openstreetmap.org/copyright), Stand 11.12.2026. Sie berücksichtigt die Richtung des OSM-Wegs und Angaben für die Stadtbahn. Die [Dokumentation von OpenRailwayMap](https://wiki.openstreetmap.org/wiki/DE:OpenRailwayMap/Tagging) beschreibt die Felder. Signalabhängige und zeitweise Beschränkungen fehlen. Kurze Datenlücken erhalten den niedrigeren Nachbarwert. Für längere Lücken verwendet das Spiel seine Kurven- und Rampenschätzung.

Die Daten sind in beiden Spielversionen enthalten. Nach Änderungen am Gleisnetz lassen sie sich so erneuern.

1. Mit `python scripts/build-speeds.py /pfad/zu/den/pbf-dateien` die gleichen fünf Geofabrik-Auszüge wie für `build-sidetracks.py` einlesen. Dafür werden Node.js und die Python-Pakete `osmium`, `pyproj`, `shapely` ab Version 2, `numpy` und `orjson` benötigt.
2. Mit `python scripts/build-speeds.py --check` die Zuordnung zum aktuellen Gleisnetz prüfen.
3. Mit `node scripts/check-speeds.mjs` die Abdeckung aller Linienvarianten in beiden Richtungen ermitteln.

## Webfassung bauen und lokal prüfen

Führe alle Befehle im Projektordner aus. Installiere dort mit `npm ci` die Spielabhängigkeiten und mit `npx playwright install chromium` den Testbrowser. Das zweite npm-Projekt in `web/` enthält die Werkzeuge für die Veröffentlichung.

1. Erzeuge mit `npm run build` die Offlinefassung und die Website.
2. Prüfe mit `npm run check:build` die Dateien, Lizenztexte und Verweise.
3. Vergleiche mit `npm run check:districts` die aufgeteilten Kartendaten mit den Originalen.
4. Prüfe mit `npm run test:web` die vier Einstiege in Chromium.
5. Prüfe mit `npm run test:mobile` das Hochformat und das Wiederholen nach einem abgebrochenen Download.

Die Tests beantworten Anfragen aus `dist/web/`. Sie benötigen keinen Server. Für einen zusätzlichen WebKit-Durchlauf installiere `npx playwright install webkit`. Starte dann in einer POSIX-Shell `WEBKIT=1 npm run test:mobile`.

Du kannst `npm run build:web` mehrmals ausführen. Das Skript ersetzt den lokalen Ausgabeordner erst nach erfolgreichem Build. Für einen separaten Export akzeptiert `node scripts/build-web.mjs /pfad/zur/ausgabe` einen leeren oder neuen Ordner.

## Automatische Veröffentlichung

1. GitHub Actions prüft das Spiel, beide Builds und das Cloudflare-Paket. Pull Requests, Forks, Pushes auf `master` und manuell gestartete Prüfungen enden hier.
2. Bei einem Push auf `main` in `tinsever/kvv-game` prüft der Job in der GitHub-Umgebung `production`, ob der Commit noch aktuell ist. Er setzt den Branch `production` auf diesen Commit. Der Branch dient nur der Freigabe und wird ohne Force-Push aktualisiert.
3. Cloudflare Workers Builds lädt diesen Commit und erstellt die Webfassung mit den beiden Lockfiles neu. Ein Probelauf vergleicht die Dateien mit dem Upload-Paket. Der Worker `kvv-tin-codes` veröffentlicht das geprüfte Paket.
4. GitHub Actions wartet, bis [version.txt](https://kvv.tin.codes/version.txt) die freigegebene Commit-ID enthält. Dann vergleicht es die vier Einstiege, das Symbol und alle Assets mit dem GitHub-Artefakt. Bei Abweichungen prüft es nur die betroffenen Dateien erneut. Die Wartezeiten betragen 5, 15, 30 und 60 Sekunden. Bleibt ein Unterschied, schlägt der Job fehl. Ein automatisches Rollback erfolgt dabei nicht.

Die GitHub-Umgebung erlaubt nur `main`. Cloudflare beobachtet ausschließlich `production`. Für diesen Branch lauten die Einstellungen in Workers Builds wie folgt.

| Einstellung | Wert |
| --- | --- |
| Projektordner | `/web` |
| Build | `npm run build:production` |
| Deployment | `npm run deploy:production` |
| Vorschauen | Aus |

Der Zugang für den Upload liegt in Cloudflare. GitHub nutzt sein kurzlebiges Job-Token. Für die lokale Entwicklung brauchst du keinen dieser Zugänge.

Die vier HTML-Seiten setzen in [`_headers`](_headers) die Direktive `no-transform`. So bleiben ihre Prüfsummen auch dann stabil, wenn Cloudflare für andere Seiten der Domain automatisch ein [Analyseskript einfügt](https://developers.cloudflare.com/web-analytics/get-started/). Für die Dateien mit Hash im Namen gilt weiterhin der lange Browser-Cache.

Web Analytics erfasst Seitenaufrufe der öffentlichen Webfassung. Der Web-Loader lädt den Cloudflare-Beacon nur auf `kvv.tin.codes`. Die Website-Kennung `KVV_WEB_ANALYTICS_SITE` muss in GitHub Actions und im Produktions-Build von Cloudflare übereinstimmen, damit beide denselben Web-Build erzeugen. Ohne Kennung lädt der Web-Loader kein Analyseskript.

Schlägt ein Cloudflare-Build fehl, prüfe unter **Workers & Pages → kvv-tin-codes → Builds** das Protokoll. Wiederhole dort den Build des aktuellen Commits. Starte anschließend in GitHub Actions den fehlgeschlagenen Job erneut. Falls bereits eine fehlerhafte Fassung online ist, aktiviere unter **Deployments** die letzte funktionierende Version und korrigiere den Fehler auf `main`.

## Manuell veröffentlichen

GitHub Actions erstellt zwei Downloads. Nur der Inhalt von **stadtbahn-web** beziehungsweise `dist/web/` gehört auf den Webserver. Die Dateien unter `assets/` tragen eine Kennung aus ihrem SHA-256-Hash. Behalte die Verzeichnisstruktur, die vier HTML-Dateien und `_headers` bei.

Die folgenden Schritte sind für die Verwaltung des bestehenden Cloudflare-Projekts `kvv-tin-codes` gedacht. Sie benötigen einen separat eingerichteten Zugang.

1. Kopiere den geprüften Website-Inhalt in einen leeren Ordner `public/` in einem separaten Arbeitsverzeichnis.
2. Kopiere `web/package.json`, `web/package-lock.json`, `web/cloudflare.config.ts` und `web/wrangler.config.ts` neben `public/`.
3. Installiere in diesem Arbeitsverzeichnis die Werkzeuge mit `npm ci`.
4. Halte mit `npx --no-install cf workers deployments list --worker kvv-tin-codes` die bisherige Version für eine mögliche Rückkehr fest.
5. Prüfe mit `npx --no-install cf deploy --dry-run` den Quellordner und die Domain. Nur `kvv.tin.codes` soll aktiv sein.
6. Vergleiche die Dateien mit `diff -qr public .cloudflare/output/v1/workers/default/assets`.
7. Lade bei freigegebener Veröffentlichung mit `npx --no-install cf deploy --prebuilt` den geprüften Build hoch.
8. Vergleiche im Projektordner mit `node scripts/verify-web.mjs dist/web` die öffentlichen Dateien mit dem veröffentlichten Stand. Bei einem Download aus GitHub Actions gib stattdessen den Pfad zum entpackten Artefakt an.
9. Prüfe mit `node scripts/test-web.mjs --live` die öffentlichen Einstiege. Für die vollständigen Spielabläufe dient `node tests/browser.mjs --live`.

Der Dienst braucht weder einen laufenden Prozess noch gespeicherte Zugangsdaten im Webverzeichnis. Bei einer fehlerhaften Aktualisierung lässt sich im Cloudflare-Dashboard die letzte funktionierende Version wieder aktivieren.

## Bildmaterial

Die Ladeansicht und die Linkvorschau verwenden echte Spielaufnahmen aus `web/captures/`. `web/starts.js` ordnet jedem Einstieg ein Querformat mit 1600 × 900 Pixeln und ein Hochformat mit 1080 × 1350 Pixeln zu.

Erzeuge zuerst mit `npm run build:inspect` die Diagnosefassung. Mit `node scripts/product-shots.mjs 02` erhältst du dann eine neue Aufnahme des Bahnhofsvorplatzes in `dist/produktbilder/`. Über `CAPTURES` lässt sich ein eigener Ausgabeordner wählen. Die lokalen Originale und ZIP-Dateien bleiben außerhalb des Builds.

Die Datenquellen des Spiels stehen im Pausenmenü. Die Modelle orientieren sich an Vermessungsdaten, Fahrplandaten und OpenStreetMap. Einzelne Details wie Fassaden, Vegetation und fehlende Höhenangaben sind angenähert.

# Stadtbahn Karlsruhe

Fahre mit der S4 über die Brücke nach Bretten, wechsle am Hauptbahnhof den Führerstand oder erkunde den Karlsruher Stadtbahntunnel. Der private 3D-Simulator läuft im Browser und enthält 98 Linienvarianten von VBK und AVG.

[Linienfahrt starten](https://kvv.tin.codes/) · [Bretten Bahnhof](https://kvv.tin.codes/bretten) · [Bahnhofsvorplatz](https://kvv.tin.codes/hbf) · [Sprint 320](https://kvv.tin.codes/sprint)

![Spielaufnahme der Linie 2 auf dem Karlsruher Bahnhofsvorplatz](web/captures/02-bahnhofsvorplatz.jpg)

## Lokal spielen

Du brauchst Node.js und npm. Die getestete Node-Version steht in [`.nvmrc`](.nvmrc). Mit nvm kannst du sie im Projektordner über `nvm install` auswählen.

1. Installiere die Abhängigkeiten mit `npm ci`.
2. Baue das Spiel mit `npm run build`.
3. Öffne die erzeugte `index.html` im Projektordner in einem Browser mit WebGL 2.

Die Datei enthält Spiel, Schriften und Karten. Du kannst sie einzeln kopieren und offline öffnen. Für den Build liegen die aufbereiteten Daten bereits im Projekt. Du brauchst weder GIS-Werkzeuge noch Zugangsdaten.

Im Linienbetrieb sind GT6-70D/N, [GT8-70D/N](https://de.wikipedia.org/wiki/GT8-70D/N) und NET 2012 im Spiel auf 80 km/h begrenzt, der [ET 2010](https://www.avg.info/index.php?id=1791) und der [GT8-100C/2S](https://de.wikipedia.org/wiki/GT8-100C/2S) auf 100 km/h. Der Bremsassistent berücksichtigt zusätzlich die Streckenlimits. In der freien Fahrt sind mit den Linienfahrzeugen 160 km/h möglich.

Die Modelle des [GT6-70D/N](https://de.wikipedia.org/wiki/GT6-70D/N) und GT8-70D/N sind 29,686 m beziehungsweise 39,686 m lang (über Kupplung). Wagenkästen, Fenster, Türen, Dachaufbauten und Drehgestelle folgen den Seitenansichten von [GT6](https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt670dn-X800.gif) und [GT8](https://www.trampicturebook.de/tram/astolfi/karlsruhe/gt870dn-X800.gif), Lackierung und Anbauteile Fotos des [Wagens 230](https://commons.wikimedia.org/wiki/File:2024-12-27_Karlsruhe_VBK_230,_Gottesauer_Platz.jpg) und des [Wagens 238](https://commons.wikimedia.org/wiki/File:Karlsruhe_asv2022-10_img20_Tram_Mathystr.jpg). Instrumententräger und Leuchten sind nach einem Foto des [Wagens 222 ohne Frontscheibe](https://commons.wikimedia.org/wiki/File:VBK_222_ohne_Frontscheibe.jpg) gestaltet. Der Innenraum orientiert sich an einem [Foto aus dem GT8](https://commons.wikimedia.org/wiki/File:KarlsruheTram2.jpg) mit den später eingebauten roten Sitzen. Die Sitzreihen sind geschätzt und ergeben die veröffentlichten 88 beziehungsweise 123 Plätze.
Beide Fahrzeuge haben nur rechts Türen; an einem linken Bahnsteig bleiben sie geschlossen.

Auf den Linien 6, S31 und S32 fährt der ältere GT8-100C/2S (Wagen 801 bis 836). Er ist 37,61 m lang (über Kupplung), hat drei Wagenteile, vier Türen je Seite und einen 1 m hohen Fahrgastraum mit Stufen im Einstieg. Hauptmaße, Türen, Fenster und die 100 Sitzplätze folgen einer [Zeichnung mit Seitenansicht und Grundriss](https://www.transportfever.net/wsc/attachment/62602-0501-jpg/); Front, Kupplung und Dachaufbauten sind nach Fotos der Wagen [819](https://commons.wikimedia.org/wiki/File:Karlsruhe_-_Düwag_GT8-100C-2S_-_AVG_819_-_2019-05-19_11-31-29.jpg) und [813](https://commons.wikimedia.org/wiki/File:Gaggenau-2.JPG) geschätzt.

## Strecke und Fahrbetrieb

Öffne mit **L** den Netzplan. Wähle Start und Ziel. Mit **+ Über** fügst du bis zu vier Zwischenhalte hinzu. Tippe den Namen ein oder wähle den Halt auf der Karte. Der Richtungstausch kehrt auch die Reihenfolge der Zwischenhalte um.

Unter **Pause → Einstellungen → Fahrbetrieb** stellst du die **Spieluhr** ein. Auf Touchgeräten heißt der Menüpunkt **Grafik & Betrieb**. Ohne eigene Zeitwahl springt die Uhr mit **N** auf 02:00 Uhr der nächsten Nacht. Ein zweiter Druck bringt dich zur Tageszeit zurück. Nach einer eigenen Zeitwahl ändert **N** nur die Beleuchtung.

In der **Freien Fahrt** kannst du unter **Fahrbetrieb** auch **Linie** und **Zielanzeige** eintragen. Deine Beschilderung bleibt beim Abbiegen und Wenden erhalten. Leere die Felder für die automatische Anzeige.

## Fahrplan und Gegenverkehr

Mit **I** öffnest du den Fahrplan deiner Linienfahrt. Das Spiel pausiert dabei. Es berechnet deine Sollzeiten aus Streckenlänge, Tempolimits und Haltezeiten. Im Führerstand zeigt das rechte Display die nächste Abfahrt oder Ankunft und die Sollzeiten der nächsten Halte. Vor einer Weiche siehst du dort den Fahrweg.

Die Bahnsteigtafeln und der Gegenverkehr nutzen gespeicherte Sollfahrpläne im GTFS-Format. Auf ausgewählten Strecken fahren auch Regionalzüge und S-Bahnen der DB. Das Spiel simuliert die Fahrbewegungen und ruft keine Echtzeitdaten ab.

Ist der nächste eingleisige Abschnitt schon durch einen Gegenzug belegt, wartest du in der Linienfahrt am Ausweichgleis. Schließe die Türen und beachte den Countdown „Gegenverkehr“. Verzögert sich die geplante Abfahrt dadurch, verschiebt das Spiel die folgenden Sollzeiten. In der freien Fahrt entfällt diese Wartepflicht.

## Am Bahnsteig

Halte möglichst am H-Schild. Der normale Spielraum beträgt 7 m davor und dahinter. In der freien Fahrt kannst du an Fahrgasthalten schon 15 m vorher halten. An langen Bahnsteigen hast du mehr Spielraum, wenn alle Türen an der Bahnsteigkante liegen. Für Wendemanöver und Betriebshalte gelten die normalen Grenzen.

Bei Fahrgasthalten zählt die Türfreigabe als Ankunft. Bis zu einem Meter Abweichung vom Haltepunkt und bis zu vier Sekunden Verspätung bleiben ohne Abzug. Früh ankommen kostet keine Punkte. Der Autopilot wartet bei offenen Türen bis kurz vor der geplanten Abfahrt. Du selbst darfst nach dem Fahrgastwechsel früher losfahren, wenn die Strecke frei ist.

Die Ansagen schaltest du unter **Fahrbetrieb** ein oder aus. Fehlt eine lokale deutsche Stimme oder startet sie nicht, spielt der Simulator vorbereitete Ansagen ab. Die Offlinefassung enthält die Sprachdateien. Die Webfassung lädt sie bei Bedarf als Paket.

| Taste | Funktion |
| --- | --- |
| **T** | Türen schließen oder im Stand öffnen. Nur Türen am Bahnsteig öffnen sich. |
| **W** / **S** | Beschleunigen oder bremsen |
| **,** / **.** | Links oder rechts blinken, noch einmal drücken zum Ausschalten. Der Autopilot blinkt beim Abbiegen selbst. |
| **I** | Fahrplan mit Soll- und Ist-Zeiten öffnen oder schließen |
| **G** | Zwischen Linienfahrt und freier Fahrt wechseln. In der freien Fahrt ist die Linie E voreingestellt. |
| **Q** / **E** | In der freien Fahrt die nächste Weiche stellen |
| **L** / **O** | Netzplan oder Gleiswahl öffnen |
| **C** | Kamera wechseln |
| **2** / **D** | Führerstand wählen / zwischen Strecke und Pult wechseln |
| **Esc** | Pausenmenü mit Hilfe und Datenquellen öffnen |

## Was ist neu?

Unter **Pause → Was ist neu?** siehst du bis zu zwölf Änderungen nach Datum gruppiert. Offline- und Webfassung lesen beim Build dieselbe [Liste](src/data/changelog.json). Dafür ist kein Git-Zugriff nötig.

1. Beginne die erste Zeile deines Commits mit `Spiel: `, zum Beispiel `Spiel: In Durlach, am Tivoli und an der Europahalle wenden`.
2. Führe nach dem Commit in einem Checkout mit vollständiger Git-Historie `npm run changelog` aus.
3. Committe die aktualisierte `src/data/changelog.json` ohne das Präfix `Spiel: `. GitHub Actions prüft die Liste mit `npm run changelog:check`.

## Wendeschleifen

Wähle in der freien Fahrt vor dem Halt mit **Q** oder **E** die **Wendeschleife**. Mit **O** siehst du beide Fahrwege. Zum Ausprobieren fahre mit der 3 vom Hammweg Richtung Waidweg. Im Linienbetrieb wählst du am Ziel **Rückfahrt über Wendeschleife**. Die Fahrt beginnt dort, wo die Fahrgäste ausgestiegen sind. Fahre zum Abfahrtsbahnsteig und öffne dort wieder die Türen.

Für Haus Bethlehem wähle die Schleife spätestens rund 50 m vor dem Halt Richtung Hochstetten. Der Entscheidungspunkt liegt im Spiel etwa 75 m vor der abzweigenden Weiche.
Die separate Gleisfahrt ist in Haus Bethlehem und Hochstetten derzeit nicht verfügbar; dort funktioniert die Schleife in der Linienfahrt beziehungsweise freien Fahrt.

Zusätzliche Schleifen gibt es am Tivoli, an der Europahalle, am Durlacher Bahnhof, in Blankenloch Nord, am Reitschulschlag, am Dornröschenweg, in Ettlingen Albgaubad, an der Haltestelle Haus Bethlehem, in Neureut Kirchfeld, Leopoldshafen Frankfurter Straße, am Waidweg, am Hirtenweg und am Jägerhaus. Bahnen aus dem Westen wenden ab Mühlburger Tor über das Gleisoval am Kaiserplatz, ohne an der Wende Europaplatz zu halten. An der Battstraße zeigt das Spiel die im Kartenbestand als stillgelegt markierten Gleise nur in der Umgebung.

## Fahren am Pult

Klicke oder tippe im Führerstand auf die Tasten. Der rote Taster links neben dem grünen schließt die Türen. Der grüne gibt die Türen am Bahnsteig frei. Ziehe den schwarzen Hebel links nach oben zum Fahren oder nach unten zum Bremsen. Je weiter du ziehst, desto stärker reagiert der Zug. Beim Loslassen kehrt der Hebel in die Nullstellung zurück.

Der große rote Knopf rechts oben löst die Notbremsung aus. Der blaue links oben betätigt die Glocke. Die beiden gelben Tasten rechts oben schalten die Blinker, die rote dazwischen den Warnblinker. Der Wischer hat die Stellungen Automatik, Ein und Aus. Mit einem Klick auf den Rundtacho wechselst du die Ansicht. Ziehe am Fenster, um dich umzusehen.

Die Anordnung folgt den Fotos des NET 2012 in der [VBK-Broschüre, Seiten 16 und 17](https://www.vbk.info/fileadmin/user_upload/vbk/Dateien/Service/VBK_Broschuere_Citylink.pdf#page=14). Alle Fahrzeuge nutzen dieses Pult. Maße sind geschätzt. Die Anzeigen und die Belegung der Tasten sind auf das Spiel abgestimmt.

## Grafik

Öffne **Pause → Einstellungen → Grafik**. Auf dem Desktop ist „Hoch“ voreingestellt. Auf Touchgeräten öffnest du die Grafik direkt über **Pause → Grafik & Betrieb**. Meldet der Browser höchstens 4 GB Arbeitsspeicher, startet das Spiel dort mit „Sparsam“. Sonst startet es mit „Normal“. Die Anzeige nennt die tatsächliche Auflösung. Der Browser speichert deine Auswahl lokal, wenn er das zulässt.

„Sparsam“ begrenzt die Pixelzahl auf Touchgeräten auf 720p und am Desktop auf Full HD. „Normal“ erlaubt bis zu WQHD. „Hoch“ nutzt die Bildschirmauflösung bis zur Pixelzahl von 4K. „Ultra“ berechnet bei 16∶9 ein Bild mit 3840 × 2160 Pixeln. „Kino“ berechnet intern bis zu 4800 × 2700 Pixel und verkleinert das Bild anschließend auf 4K. Andere Formate behalten ihr Seitenverhältnis. Für Touchgeräte und schwächere Grafikchips gelten niedrigere Grenzen.

Die dynamische Auflösung verringert die Pixelzahl auf bis zu die Hälfte je Bildseite, wenn das Bild während der Fahrt unter etwa 40 Bilder pro Sekunde fällt. Ist wieder Leistung frei, steigt sie schrittweise. Unter **Grafik** kannst du sie ausschalten. Solange du noch keine Grafik gewählt hast und das nicht reicht, wechselt das Spiel zum nächstniedrigeren Profil.

Die Sichtweite steuert den Übergang von detaillierten Gebäuden, Bäumen und Böden zum Fernmodell. Steile Hänge, Böschungen und Stützmauern sind aus Höhen- und Straßendaten abgeleitet. Ihre Form und Materialien können vom Vorbild abweichen.

## Entwickeln

Mit `npm run dev` erzeugst du die Diagnosefassung. Öffne `dist/inspect/index.html`. Sobald du eine Datei in `src/` speicherst, baut das Skript die Seite neu. Lade sie danach im Browser neu.

Die Linienzuordnung, Nummernbereiche und Höchstgeschwindigkeiten im Linienbetrieb (`maxSpeed` in km/h) stehen in [vehicle-types.js](src/data/vehicle-types.js). Jede Linie kann momentan nur einem Fahrzeugtyp zugeordnet werden: Bei mehrfacher Zuordnung gewinnt der erste Eintrag. Explizite Linien haben Vorrang vor Präfixen; nicht zugeordnete S-Linien nutzen den ET 2010, FEX-Linien den GT8-100C/2S, alle anderen `default` (NET 2012). `ET2010` ist keine Liniennummer, sondern eine Fahrzeugkennung für die S2-Sonderfahrt Hauptbahnhof–Messe; sie wählt einen gekuppelten ET 2010 statt des sonstigen S2-Fahrzeugs. `coupledLines` legt Doppeltraktionen fest. Die freie Fahrt behält ihre höheren Geschwindigkeitsgrenzen.

| Befehl | Ergebnis |
| --- | --- |
| `npm run build:offline` | Eine eigenständige `index.html` im Projektordner |
| `npm run build:web` | Statische Website in `dist/web/` mit vier Einstiegen und nachladbaren Kartendaten |
| `npm run build` | Beide Spielfassungen |
| `npm run build:inspect` | Einmaliger Build mit `window.inspectSimulation` in `dist/inspect/` |
| `npm test` | Tests für Simulation, Darstellung, Strecken und Build-Skripte |
| `npm run check` | Tests, beide Builds, Datenprüfungen und lokale Browserfahrten |
| `node scripts/check-road-bed.mjs` | Optionale netzweite Höhenprüfung für Fahrbahnen und Gelände |

Die Höhenprüfung vergleicht pro Fahrbahndreieck vier Punkte mit dem ursprünglichen Höhenraster und der sichtbaren Geländegeometrie. Sie prüft jede Kachel einzeln. Bei übereinanderliegenden Straßen und Bahntrassen können auch korrekte Unterführungen als Treffer erscheinen.

Installiere vor dem ersten Browserdurchlauf mit `npx playwright install chromium` den zum Lockfile passenden Browser. Unter Linux kann `npx playwright install --with-deps chromium` zusätzlich die Systembibliotheken installieren. Die Browsertests lesen lokale Dateien. Du brauchst keinen Webserver.

### Ansagen und Regionalfahrpläne aktualisieren

Für neue Haltestellennamen erzeuge mit `uv run --no-project --with espeakng-loader==0.2.4 python scripts/build-announcements.py` die Datei `src/data/announcements.json`. Das [Skript](scripts/build-announcements.py) benötigt Node.js und FFmpeg. Es verwendet [eSpeak NG](https://github.com/espeak-ng/espeak-ng#license-information) (GPL 3 oder neuer). Das Spiel enthält nur die erzeugten MP3-Aufnahmen.

Für den DB-Gegenverkehr nutze die zum KVV-Kalender passenden Daten.

1. Lege das [NVBW-Archiv für den Regierungsbezirk Karlsruhe](https://www.nvbw.de/fileadmin/user_upload/service/open_data/fahrplandaten_ohne_liniennetz/rbkarlsruhe.zip) unter `raw-data/rbkarlsruhe.zip` ab. Der Download wechselt regelmäßig. Der [Import](scripts/build-regional-timetable.py) erwartet die Version `20261226`. Für neuere Daten prüfe zuerst Linien, Gleiszuordnungen und Quellenangaben.
2. Erzeuge nach Änderungen an Regionalgleisen oder Bahnsteigzuordnungen mit `node scripts/build-counter-rails.mjs` die Gegenrichtung neu.
3. Erstelle mit `python3 scripts/build-regional-timetable.py raw-data/rbkarlsruhe.zip` die Datei `src/data/regional-timetable-data.json`. Wiederhole diesen Schritt auch nach einem Wechsel des KVV-Fahrplans.

## Mitmachen

Die [Anleitung für Mitwirkende](CONTRIBUTING.md) zeigt den Einstieg in den Code, eine reproduzierbare Testfahrt und die Prüfungen für Pull Requests. Die [Geodaten-Anleitung](scripts/README.md) beschreibt die optionalen Python-Werkzeuge. Informationen zu Ladebildern, Webtests und Veröffentlichung stehen in der [Web-Dokumentation](web/README.md).

Der [GitHub-Actions-Workflow](.github/workflows/ci.yml) prüft Pull Requests und Pushes auf `main` und `master`. Er lässt sich auch manuell starten. Erfolgreiche Prüfungen stellen **stadtbahn-offline** und **stadtbahn-web** sieben Tage lang als separate Downloads bereit.

Nach einem erfolgreichen Push auf `main` im Originalprojekt veröffentlicht Cloudflare die Webfassung automatisch auf [kvv.tin.codes](https://kvv.tin.codes/). GitHub Actions vergleicht anschließend die Website mit dem geprüften Build. [Aktuellen Lauf ansehen](https://github.com/tinsever/kvv-game/actions/workflows/ci.yml).

## Lizenz und Datenquellen

Der eigene Programmcode steht unter der [MIT-Lizenz](LICENSE). Du kannst ihn zum Beispiel für eine andere Stadt anpassen und weitergeben. Behalte bei der Weitergabe von Kopien oder wesentlichen Teilen den Copyright-Hinweis und den Lizenztext bei.

Für mitgelieferte Daten, Texturen, Bibliotheken und Schriften gelten die jeweiligen Bedingungen der Quellen. Das gilt auch für aufbereitete Daten in [src/data](src/data/).

| Inhalt | Quelle und Lizenz |
| --- | --- |
| Gleise, Straßen, Gebäudegrundrisse und Streckenlimits | © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Auszüge von [Geofabrik](https://download.geofabrik.de/europe/germany.html), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Sollfahrplan und Haltestellen | [KVV GTFS](https://www.kvv.de/fahrplan/fahrplaene/open-data.html), CC0 |
| DB-Regionalverkehr und S-Bahnen, auf gemeinsame Streckenabschnitte und Gleise begrenzt und komprimiert | [NVBW / MobiData BW® · Sollfahrplandaten](https://www.mobidata-bw.de/dataset/soll-fahrplandaten-baden-wurttemberg), Stand 26.12.2026, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) |
| Zusätzliche Baumstandorte in der Nordstadt, der Innenstadt, an der Albtalbahn und an der Durlacher Allee in Durlach, ausgewählt und gerundet | [Stadt Karlsruhe, Fachpläne – Baumkataster](https://transparenz.karlsruhe.de/dataset/fachplane-baumkataster), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) |
| 3D-Gebäudemodell Karlsruhe | [Stadt Karlsruhe](https://transparenz.karlsruhe.de/dataset/3d-gebaudemodell-der-stadt-karlsruhe), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Gebäudemodelle, Luftbilder und Höhen | [LGL Baden-Württemberg](https://opengeodata.lgl-bw.de/) und © [GeoBasis-DE / LVermGeoRP](https://geoshop.rlp.de/opendata-geb3dlo.html) 2026, bearbeitet, [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) |
| Bahnsteigangaben | [NVBW / MobiData BW](https://www.nvbw.de/fileadmin/user_upload/service/open_data/haltestellen/SPNV/BFRK_Haltesteig.csv), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0). Für ergänzende Angaben von AVG und DB InfraGO siehe [Quellen im Spiel](src/ui/menus.js). |
| Fernsicht und Landbedeckung | [Mapzen Terrain Tiles / EU-DEM](https://registry.opendata.aws/terrain-tiles/) mit Copernicus-Daten der EU. [ESA WorldCover 2021](https://doi.org/10.5281/zenodo.7254221) unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| Zusätzliche Baumstandorte zwischen Waldstadt und Durlacher Tor, ausgewählt und gerundet | [Stadt Karlsruhe, Fachpläne – Baumkataster](https://transparenz.karlsruhe.de/dataset/fachplane-baumkataster), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) |
| Bibliotheken | [Three.js](https://github.com/mrdoob/three.js/blob/r180/LICENSE) und [fflate](https://github.com/101arrowz/fflate/blob/master/LICENSE), jeweils MIT |
| Schriften | Inter und Barlow Condensed, [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/) |

Die komprimierten Bodentexturen stammen von [Poly Haven](https://polyhaven.com/en/license) unter CC0. Verwendet werden [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02), [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01), [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Rock Face 04](https://polyhaven.com/a/rock_face_04) und [Old Stone Wall 02](https://polyhaven.com/a/old_stone_wall_02).

In beiden Builds findest du unter **Pause → Datenquellen** die Lizenztexte für Code und Schriften sowie die [Quellen und Bearbeitungshinweise](src/ui/menus.js). Fahrzeiten, Fahrzeuge, Signale und Teile der Umgebung sind simuliert.

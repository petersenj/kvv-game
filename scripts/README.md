# Karten und Fahrplandaten

Für den [normalen Build](../README.md) genügt Node.js. Die JSON-Dateien in `src/data/` enthalten den aufbereiteten Datenstand. Beide Spielfassungen lesen dieselben Dateien. Der Web-Build teilt vier große Ebenen in Bezirke auf.

## Daten ohne Rohmaterial prüfen

Die folgenden Befehle laufen im Projektordner. Die Beispiele verwenden Python 3.12 und eine POSIX-Shell.

1. Installiere mit `npm ci` die JavaScript-Abhängigkeiten. Mehrere Prüfungen verwenden den Decoder des Spiels.
2. Erzeuge mit `python3.12 -m venv .venv` eine lokale Python-Umgebung.
3. Aktiviere sie mit `source .venv/bin/activate`. Unter Windows mit PowerShell verwendest du `.venv\Scripts\Activate.ps1`.
4. Installiere die Werkzeuge mit `python -m pip install --only-binary=:all: -r scripts/requirements.txt`.
5. Prüfe mit `python -m compileall -q scripts` die Syntax aller Python-Dateien.
6. Starte mit `python scripts/check-geodata.py` die dreizehn Prüfungen der aufbereiteten Daten.
7. Starte mit `npm run check` die Prüfungen im Simulator. Installiere dafür vorher Chromium wie in der [Entwicklungsanleitung](../CONTRIBUTING.md) beschrieben.

Die Prüfungen lesen nach der Installation lokale Dateien. Die CI ruft keine Datenportale ab. Einzelne **Importe** benötigen dagegen Originaldaten und können große Downloads starten. Einige Werkzeuge schreiben die entsprechenden Dateien unter `src/` direkt neu.

### Geometrie und Datenstand unterscheiden

Die Gebäude in `src/data/region-data.json` und die entfernten Dächer in `src/data/terrain-roofs.json` wurden mit einer früheren Fassung von `src/data/rail-data.json` erzeugt. Deshalb zeigen die Prüfungen eine Warnung. Die gespeicherten Prüfsummen dokumentieren weiterhin die tatsächliche Importgrundlage.

- `python scripts/build-region.py --check-geometry` prüft die Gebäudeumrisse, ihre Kachelzuordnung und den Abstand zu den aktuellen Strecken.
- `npm run check:terrain` prüft die Geländeabdeckung entlang der heutigen Fahrwege. Es testet auch die 3D-Puffer und die Freigabe der Texturen.
- `python scripts/build-region.py --check` und `python scripts/build-terrain.py --check` verlangen zusätzlich identische SHA-256-Prüfsummen der Gleisdatei. Beide melden beim aktuellen Stand die Abweichung. Führe sie nach einer Neuerzeugung der beiden Ebenen aus.

Diese Unterscheidung ist wichtig, wenn du einen Gleisverlauf verschiebst. Ein freier Fahrweg belegt nur, dass die vorhandenen Gebäude die Trasse frei lassen. Ob am neuen Rand des Korridors Gebäude fehlen, lässt sich mit den ursprünglichen Kartendaten prüfen.

## Daten aktualisieren

Lege Rohdaten in `raw-data/` und Zwischenergebnisse in `.cache/` ab. Beide Ordner sind vom Repository ausgeschlossen. Führe die Skripte vom Projektordner aus. Verwende für einen neuen Quellenstand einen frischen Cache. Beschreibe im Pull Request die Quellen, den Stichtag, deine Befehle und die betroffenen Strecken. Prüfe die Änderungen anschließend in beiden Richtungen.

| Bereich | Werkzeuge und Abhängigkeiten |
| --- | --- |
| Haltestellen und Linien | [extract-gtfs.py](extract-gtfs.py) liest das [KVV-GTFS-Archiv](https://www.kvv.de/fahrplan/fahrplaene/open-data.html). [network.py](network.py) ordnet die Linienvarianten zu. Die Auswahl ist auf den Feed `20261211` abgestimmt. Bei einem neuen Feed müssen die Fahrtmuster neu ausgewählt werden. |
| Abfahrten und Gleisnummern | [build-platform-codes.py](build-platform-codes.py) und [build-timetable.py](build-timetable.py) verwenden den Netzstand und die Fahrplandaten. |
| Gleisverläufe und Weichen | [rails.py](rails.py) erzeugt Verbindungen zwischen den Halten. [build-sidetracks.py](build-sidetracks.py) erstellt den Gleisgraphen. [build-speeds.py](build-speeds.py) ordnet ihm die Streckenlimits zu. |
| Haltemarkierungen | [build-stop-markers.py](build-stop-markers.py) exportiert Sh-7- und Ne-5-Signale sowie `stop_position`-Knoten mit `tram=yes`, `light_rail=yes` oder `train=yes` zur Prüfung. Es bewahrt OSM-Tags, Beschriftungen und benachbarte Gleispunkte auch unterirdisch. |
| Bahnsteige und Ausstattung | [build-platforms.py](build-platforms.py) verarbeitet die Umrisse. Die Kataloge für AVG und DB liegen in diesem Ordner. [build-rail-furniture.py](build-rail-furniture.py) ergänzt die Ausstattung. |
| Ferne Landschaft | [build-far-ground.mjs](build-far-ground.mjs) tastet die Geländevermessung alle 32 m ab und schreibt `src/data/far-ground-data.json`. Führe es nach jeder Änderung an `ground-data.json`, `forbach-ground-data.json` oder den Korrekturen in `relief.js` aus. |
| Gebäude | [build-city.py](build-city.py) verarbeitet das [Karlsruher 3D-Modell](https://transparenz.karlsruhe.de/dataset/3d-gebaudemodell-der-stadt-karlsruhe). [build-region.py](build-region.py) erfasst weitere Gebäude. [build-terrain.py](build-terrain.py) liefert unter anderem die entfernten Dächer. |
| Straßen und Verkehr | [build-roads.py](build-roads.py) berücksichtigt die aktuelle Gleislage. Erzeuge die Fahrspuren mit [build-traffic.py](build-traffic.py) erst danach. |
| Flussbetten | [build-river-beds.mjs](build-river-beds.mjs) öffnet die Flussbetten unter Brücken, wo das Höhenmodell die Fahrbahn oder einen zu flachen Graben enthält. Nach [build-ground.py](build-ground.py) ausführen. |
| Höhen und Gelände | [height_raster.py](height_raster.py) bereitet Höhenraster vor. [build-ground.py](build-ground.py) setzt die Daten aus [build-grades.py](build-grades.py), [build-relief.py](build-relief.py) und [build-roads.py](build-roads.py) voraus. |
| Gleise in der Fahrbahn | [build-street-rails.py](build-street-rails.py) übernimmt Straßen mit `embedded_rails` und Straßenbahngleise mit eigenem `surface` unverändert aus OSM nach `src/data/street-rails.json`. Dort liegen die Schienen bündig in Asphalt oder Pflaster. Ein Gleis ohne `surface`, das innerhalb der Fahrbahn einer Straße verläuft (B 3 am Turmberg), übernimmt deren Belag. Die Straße wird bis über das Gleis verbreitert. Ein Gleis mit `psv=yes` oder `bus=yes` befahren auch Busse, es liegt deshalb in Asphalt (Wendeschleife Turmberg). Liegt es zwischen zwei höchstens 60 m entfernten Kreuzungen mit Straßen oder Wegen, gehört es zur Straßenkreuzung (Durlacher Stachus) und ist ebenso befestigt. `--within 4800 330 5900 620` beschränkt diese beiden Regeln auf Durlach. Dazu kommen die Beläge der Straßen, Wege und Plätze bis 300 m um das Schienenpflaster (`sett`, `paving_stones`, `compacted`). Autos folgen dem Gleis, wo die Straße für sie offen ist. Markierte Fußgängerüberwege (`crossing:markings=dashes` oder `zebra`) übernimmt das Skript ebenfalls; `build-roads.py` lässt sie neben Gleisen aus. Offene Treppen (`highway=steps`) aus einer Unterführung (`tunnel=yes`) kommen mit `step_count` und `width` ebenfalls von dort, zum Beispiel an der Auer Straße; ohne `width` sind sie 2 m breit. Der Auszug darf nur Durlach enthalten (Auer Straße bis Turmberg). Das Durlacher Tor und die Kapellenstraße kommen aus einem eigenen Auszug dazu (Bereich 49.0035,8.4085,49.0100,8.4215: Wege mit `railway` oder `highway`, Knoten mit `highway=crossing`, Ausgabe `out meta`). `--add 1150 -655 1425 -400` erneuert nur die Wege, deren Mitte in diesem Rechteck liegt, und lässt alle übrigen stehen. Fehlt eine Fläche, ergänze sie in OSM und führe das Skript erneut aus. |
| Asphalt in Straßenkreuzungen mit Gleisen | [build-junction-areas.mjs](build-junction-areas.mjs) sucht die Lücken zwischen Fahrbahnen und Gleisen (Durlacher Stachus und Durlacher Tor) und schreibt `src/data/junction-areas.json`. In diesen Kreuzungen liegen Gleise, Straßen und Gelände auf einer gemeinsamen Höhe ([junction-level.js](../src/track/junction-level.js)). Nach `build-roads.py` oder `build-street-rails.py` neu ausführen, `--check` prüft den Stand. |
| Schräge Bahnübergänge | [build-slanted-crossings.mjs](build-slanted-crossings.mjs) legt den Belag eines Übergangs an die Straße statt quer zum Gleis und schreibt `src/data/slanted-crossings.json`. Für einen weiteren Übergang genügt ein Punkt auf der Straße in der Liste `sites`. Verlauf und Breite kommen aus den Straßendaten, die Gleise aus dem Gleisgraphen. Die Fahrbahn steigt dort auf die Höhe der Schienen und läuft an beiden Enden auf 12 m aus. Nach [build-roads.py](build-roads.py) und [build-sidetracks.py](build-sidetracks.py) ausführen. |
| Fahrleitung in der Innenstadt | [build-wall-anchors.mjs](build-wall-anchors.mjs) sucht zwischen Ebertstraße und Kaiserplatz sowie zwischen Durlacher Tor und Poststraße, zwischen Durlacher Tor und Hauptfriedhof und in der Durlacher Pfinztalstraße Hausfassaden für die Querseile, setzt in Durlach an der Haltestelle Turmberg und in der Gymnasiumstraße Masten auf die Gehwege, in der Kriegsstraße bis zur Tullastraße, in der Kapellenstraße und in der Philipp-Reis-Straße die Mastpaare aus Luftbild (DOP20, LGL Baden-Württemberg, dl-de/by-2-0) und OSM und schreibt `src/data/wall-anchors.json`. Nach Änderungen an Gebäuden oder Gleislage neu ausführen, `--check` prüft den Stand. |

Die S2-Sonderfahrt zur Messe ist in `network.py` ergänzt. Sie fährt ohne Halt durch Hallenbad. Ihre Wendefahrt hinter Hallenbad und die Rückfahrt über das Leichtsandstraße-Abstellgleis verwenden die gesonderten Gleisverläufe aus [rails.py](rails.py). Im Gegenverkehr erscheint sie nur während derselben Sonderfahrt und wird bei der Zugauswahl doppelt gewichtet.
Auch die Kurzfahrten der Linie 1 zur Auer Straße und Pfinztalstraße sind vom Gegenverkehr ausgeschlossen.

Die Baumkarten am Entenfang ergänzt [entenfang-woods.js](../src/world/terrain/entenfang-woods.js) zur Laufzeit. Die Freiflächen am östlichen Rand sind auf die Baumkarten Richtung Kühler Krug abgestimmt.

### Baumstandorte in der Nordstadt

Die zusätzlichen Standorte stammen aus dem [Baumkataster der Stadt Karlsruhe](https://transparenz.karlsruhe.de/dataset/fachplane-baumkataster) vom 19.12.2026 ([dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)). Der Import wählt Bäume bis 85 m neben den Straßenbahngleisen aus. Er prüft Abstände zu Gleisen, Straßen, Gebäuden und vorhandenen Bäumen. Die Positionen in `src/data/nordstadt-trees.json` sind in Dezimetern relativ zur Kachel gespeichert. Die dritte Zahl kennzeichnet Nadelbäume. Die Größen sind geschätzt.

```sh
mkdir -p raw-data
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=stadtteil%3D%27Nordstadt%27&outFields=stadtteil%2Cbaumart_allgemein&outSR=25832&returnGeometry=true&f=json' -o raw-data/nordstadt.json
node scripts/build-nordstadt-trees.mjs raw-data/nordstadt.json
```

### Linie 4 zwischen Waldstadt und Durlacher Tor

`build-roads.py` lässt Zäune und Mauern bis 7,1 m neben einem Gleis weg. `build-waldstadt-line.mjs` ergänzt sie zwischen Europäischer Schule und Hauptfriedhof aus OSM, darunter die 30 cm hohen Lärmschutzwände in der Kurve vor der Glogauer Straße. Masten fehlen in OSM. Sie sind auf etwa einen halben Meter genau aus dem Luftbild DOP20 abgelesen (LGL Baden-Württemberg, dl-de/by-2-0). Wo Bäume einen Mast verdecken, ist er geschätzt. Die Fahrlinie schneidet die enge Wendeschleife um bis zu 1,5 m. Dort hält der Import 2,6 m Abstand zur Fahrlinie und rückt Zäune nach innen.

Hohe Hecken stehen als Abstände zur Gleismitte in `build-waldstadt-line.mjs`. Die Hecke vor der Osteroder Straße folgt OSM (Gebüsch 667949648), die Hecken zwischen Glogauer Straße und Fächerbad dem Luftbild. Ihre Höhen sind geschätzt. An der Osteroder Straße steht hinter dem südlichen Bahnsteig eine Mauer (1599266754, 667949651 und 667949650). Ihre Höhe ist geschätzt.

OSM und Luftbild zeigen an den Haltestellen Fächerbad bis Waldstadt Zentrum noch die alten, kurzen Bahnsteige. Die neuen sind seit dem 23.11.2026 in Betrieb. Ihre Länge, Breite und Höhe und die Art der Übergänge stammen aus dem [Planfeststellungsbeschluss vom 28.2.2022](https://rp.baden-wuerttemberg.de/fileadmin/RP-Internet/Karlsruhe/Abteilung_1/Referat_17/_DocumentLibraries/Planfeststellungsbeschluesse/Haltestellen_Waldstadt/Planfeststellungsbeschluss_2022-02-28.pdf). Die Lagepläne dazu lagen nicht vor. Die genaue Lage der Bahnsteige, Übergänge, Gehweganschlüsse und des Geländers am Einkaufszentrum ist deshalb geschätzt. Die Masten rückt der Import dort an die Hinterkante. Prüfe diesen Abschnitt, sobald OSM den neuen Stand enthält.

Die Übergänge und der Rasen im Gleis zwischen Theodor-Heuss-Allee und Glogauer Straße stehen in `src/network/waldstadt-line.js`. Der Rasen stammt aus dem Luftbild, in OSM fehlt er. Dort stehen auch die Abschnitte zwischen Hirtenweg und Karl-Wilhelm-Platz, in denen die Gleise in Asphalt oder Beton liegen. Auch sie stammen aus dem Luftbild.

Die Masten reichen bis kurz vor den Hauptfriedhof. Weiter bis zum Durlacher Tor hängt die Fahrleitung an Querseilen, die `build-wall-anchors.mjs` setzt. Deren Lage ist geschätzt.

`build-karl-wilhelm-platz.mjs` übernimmt Rasenflächen, Kugelleuchten, Fahrradbügel, Papierkörbe, Streugutkiste, Schaltschränke und Litfaßsäule auf dem Karl-Wilhelm-Platz aus OSM und schreibt `src/data/karl-wilhelm-platz.json`. Formen und Höhen sind geschätzt.

Der OSM-Auszug vom 1.1.2027 kommt aus der Overpass-API. Danach folgen die Bäume aus dem Baumkataster vom selben Tag, mit denselben Regeln wie an der Durlacher Allee, aber nur bis 80 m vom Gleis. Der Server begrenzt die Zahl der Bäume je Abfrage, deshalb sind es mehrere Abfragen. Die dritte vom 2.1.2027 enthält die Kapellenstraße, durch die die Linien 2 und 3 fahren. Das Kataster enthält nur städtische Bäume. Etwa 200 weitere, vor allem zwischen Glogauer Straße und Fächerbad und an den Kleingärten südlich davon, sind als Reihen nach dem Luftbild gesetzt. Ihre einzelnen Standorte sind geschätzt.

```sh
curl -fLsS https://overpass-api.de/api/interpreter --data-urlencode 'data=[out:xml][timeout:60];way["barrier"](49.0060,8.4150,49.0465,8.4535);(._;>;);out meta;' -o raw-data/waldstadt.osm
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=459050%2C5430200%2C460000%2C5432850&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/waldstadt-trees.json
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=457300%2C5428550%2C459750%2C5430500&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/hauptfriedhof-trees.json
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=456990%2C5428260%2C457420%2C5428620&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/kapellenstrasse-trees.json
curl -fLsS https://overpass-api.de/api/interpreter --data-urlencode 'data=[out:json][timeout:50][bbox:49.0106,8.4220,49.0120,8.4245];(way["landuse"="grass"];node["highway"="street_lamp"];node["amenity"~"^(bicycle_parking|grit_bin|waste_basket)$"];node["man_made"="street_cabinet"];node["advertising"="column"];);out geom;' -o raw-data/karl-wilhelm-platz.json
node scripts/build-waldstadt-line.mjs raw-data/waldstadt.osm
node scripts/build-wall-anchors.mjs
node scripts/build-karl-wilhelm-platz.mjs raw-data/karl-wilhelm-platz.json
node scripts/build-waldstadt-trees.mjs raw-data/waldstadt-trees.json raw-data/hauptfriedhof-trees.json raw-data/kapellenstrasse-trees.json
```

### Baumstandorte in der Innenstadt

Die Straßenbäume an der Kaiserstraße, am Karlstor, in der Mathystraße, zwischen Durlacher Tor und Poststraße, in der Kriegsstraße und weiter bis zur Tullastraße, in der Philipp-Reis-Straße und auf den angrenzenden Plätzen stammen aus demselben Baumkataster, abgerufen am 26.12.2026. Der Import übernimmt nur Standorte mit Baum in den Bereichen, die von der Bahn aus zu sehen sind, und lässt bereits vorhandene Bäume aus. Bäume am Rand einer zu breit gezeichneten Fahrbahn rückt er um höchstens 1,8 m an den Bordstein. Im Osten verschiebt er außerdem ältere Bäume, die 1,5 bis 6 m neben ihrem Standort im Kataster stehen (`moved`), und stellt Bäume an Haltestellen hinter den Bahnsteig. In `src/data/inner-city-trees.json` stehen die Bäume der Kaiserstraße zwischen Europaplatz und Kaiserplatz und die der Rüppurrer Straße in Metern (dort kennzeichnet die dritte Zahl Platanen), alle anderen wie bei der Nordstadt in Dezimetern relativ zur Kachel. Die dritte Zahl ist 1 für Nadelbäume, dazu kommen 2 für einen genauer modellierten Stamm am Gleis und 4 für eine Baumscheibe im Belag. 8 steht für die jungen Bäume im Grünstreifen der Kriegsstraße, die dort alle älteren Baumdaten ersetzen. Die Größen sind geschätzt.

```sh
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=455380%2C5427000%2C458600%2C5428950&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/inner-city.json
node scripts/build-inner-city-trees.mjs raw-data/inner-city.json
```

### Bahnsteige der Albtalbahn

Dammerstock, Schloss Rüppurr, Ostendorfplatz, Tulpenstraße und Battstraße stehen in `src/data/regional-platforms-data.json` auf dem OSM-Stand vom 26.12.2026, die übrigen Stationen auf einem älteren. Von Hand ist dort nichts geändert. Mit `--stations` erneuern beide Skripte nur einzelne Stationen. Dafür genügen OSM-Auszüge der Umgebung:

```sh
python scripts/build-platforms.py raw-data --stations k1206 k1207
python scripts/build-rail-furniture.py raw-data --stations k1206 k1207
```

Das zweite Skript muss immer folgen, weil `rail-furniture.json` die Ausstattung über ihre Position in der Liste anspricht. Steht eine Wartehalle in einer Aussparung hinter dem Bahnsteig, zieht `build-platforms.py` die Fläche unter ihr durch. Was in OSM fehlt oder dort anders gemeint ist, steht als Konstante am Anfang des Skripts (`FENCED`, `UNMAPPED_FENCES`, `BRIDGE_STAIRS`, `WALL_BOARDS`).

Die weiße Ziegelmauer in `src/world/roads/track-walls.js` fehlt in OSM. Sie beginnt am nördlichen Ende des Bahnsteigs stadtauswärts am Ostendorfplatz, folgt dessen Rückkante und dann dem Gleis bis zur Tulpenstraße. Ihre Höhe ist geschätzt. Gleiche Mauern stehen hinter dem Bahnsteig stadteinwärts am Erbprinz und hinter dem Bahnsteig stadtauswärts am Albgaubad, dort mit einer Lücke für den Fußweg. Das Feld `fences` enthält die Zäune an der Rückseite der Bahnsteige. Ostendorfplatz (Richtung Innenstadt) und Tulpenstraße (stadtauswärts) folgen OSM. An der Battstraße (Richtung Innenstadt) fehlt der Zaun in OSM und steht über die ganze Länge.

Am Schloss Rüppurr führt auf beiden Seiten eine Treppe zur Fußgängerbrücke. `BRIDGE_STAIRS` in `build-platforms.py` verhindert, dass sie als Abgang im Bahnsteig gilt. Läufe, Podeste und Stufenzahl in `src/world/bridges/rueppurr-stairs.js` stammen aus OSM, Breiten und Stahlbau sind geschätzt.

### Hecken an der Albtalbahn

Zwischen dem Bahnübergang Hermann-Löns-Weg und dem Erbprinz in Ettlingen stehen beidseits der Strecke Hecken. Sie fehlen in OSM; Lage, Breite und Höhe sind geschätzt. `node scripts/build-albtal-hedges.mjs` legt sie neben das Gleis und spart Bahnsteige, Bahnübergänge, Straßen, Wege, Gebäude und Signale aus. Zwischen Erbprinz und Ettlingen Stadt steht die Hecke nur am Gleis Richtung Karlsruhe; neben dem Gleis Richtung Bad Herrenalb setzt das Skript einzelne Bäume mit geschätzten Standorten. Das Ergebnis steht in Dezimetern in `src/data/albtal-hedges.json`. Die Bäume (`trees`) haben das Format von `tiles` in `albtal-trees.json`.

### Baumstandorte an der Albtalbahn

Die Bäume zwischen Albtalbahnhof und Battstraße stammen aus demselben Baumkataster, abgerufen am 26.12.2026. Der Import übernimmt Standorte mit Baum bis 60 m neben der Strecke, die von der Bahn aus zu sehen sind, und lässt vorhandene Bäume aus. Er prüft Abstände zu Gleisen, Bahnsteigen, Straßen, Gebäuden, Gewässern und zur Unterführung Schwarzwaldstraße. Das Format von `src/data/albtal-trees.json` entspricht `tiles` und `moved` in der Innenstadt. 8 steht hier für die schmalen Säulenahorne direkt am Gleis nördlich der Battstraße. Sie rücken um höchstens 0,65 m vom Gleis ab. Die Größen sind geschätzt.

```sh
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=455650%2C5423600%2C456750%2C5427100&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/albtal.json
node scripts/build-albtal-trees.mjs raw-data/albtal.json
```

### Baumstandorte an der Durlacher Allee in Durlach

Die Bäume entlang der Strecke von der Eisenbahnbrücke an der Durlacher Allee durch die Altstadt bis Turmberg stammen aus demselben Baumkataster, abgerufen am 31.12.2026. Der Import übernimmt alle Standorte mit Baum, die höchstens 110 m vom Gleis entfernt und von der Bahn aus nicht durch Häuser verdeckt sind. Bäume am Rand einer zu breit gezeichneten Fahrbahn rückt er um höchstens 2,5 m an den Bordstein. Er hält Gleise, Bahnsteige, Fahrleitungsmasten, Häuser und die Unterführung frei. Ältere Bäume im Umkreis von 9 m entfallen. In `src/data/durlacher-allee-trees.json` stehen je Kachel Position, Höhe und Kronenbreite in Dezimetern. Die letzte Zahl ist 1 für Nadelbäume, dazu kommen 2 für einen genauer modellierten Baum an der Straße und 4 für einen vereinfachten Baum in einer dichten Gruppe (mindestens vier Nachbarn im Umkreis von 16 m). Höhe und Krone sind nach der Baumart geschätzt. Führe zuerst `build-wall-anchors.mjs` aus, damit die Masten feststehen.

```sh
curl -fLsS 'https://geoportal.karlsruhe.de/ags04/rest/services/Hosted/Baumkataster/FeatureServer/2/query?where=1%3D1&geometry=460400%2C5427200%2C462100%2C5427920&geometryType=esriGeometryEnvelope&inSR=25832&spatialRel=esriSpatialRelIntersects&outFields=genutzt%2Cbaumart_allgemein%2Cartdeut&outSR=25832&returnGeometry=true&f=json' -o raw-data/durlach.json
node scripts/build-durlacher-allee-trees.mjs raw-data/durlach.json
```

### Beispiel für eine Aktualisierung der Gebäudedaten

Die regionalen Werkzeuge erwarten fünf [Geofabrik-Auszüge](https://download.geofabrik.de/europe/germany.html) desselben Stands mit den Namen `karlsruhe.osm.pbf`, `stuttgart.osm.pbf`, `freiburg.osm.pbf`, `tuebingen.osm.pbf` und `rheinland-pfalz.osm.pbf`. Für die Abgrenzung des Stadtmodells brauchst du zusätzlich `cityjson.zip`. Die folgenden Befehle schreiben neue Spieldaten. Nutze sie nur bei einem beabsichtigten Import.

```sh
python scripts/build-city.py raw-data/cityjson.zip raw-data/karlsruhe.osm.pbf --boundary raw-data/karlsruhe.geojson
python scripts/build-region.py raw-data --city raw-data/karlsruhe.geojson
python scripts/build-terrain.py --buildings raw-data
python scripts/build-region.py raw-data --check --city raw-data/karlsruhe.geojson
python scripts/build-terrain.py --check
```

Die genauen Eingaben und Formate stehen am Anfang der einzelnen Skripte. Die Roharchive und früheren Zwischenspeicher sind kein Bestandteil des Projekts. Das Erzeugen der Website und der Offline-HTML ist unabhängig von einem vollständigen Neuimport.

`python scripts/build-stop-markers.py raw-data` schreibt
`src/data/stop-markers-data.json`; `python scripts/build-stop-markers.py --check`
prüft den Export. Mit `--output PFAD` lässt sich ein anderer Zielpfad wählen.
Die Kandidaten liegen höchstens 420 m von einer Netzhaltestelle entfernt und
ändern das Spiel nicht automatisch. Der Export vermerkt die Quelldateien und
deren Replikationszeitpunkt, falls vorhanden. Gleis, Richtung, Fahrzeugzuordnung und
das Vorhandensein einer tatsächlichen Markierung müssen vor der Übernahme
an jeder Haltestelle geprüft werden. Der Offline-Test lautet
`python -m unittest discover -s tests -p test_stop_markers.py`.

An der Kußmaulstraße fehlt in OSM am Straßenabschnitt 28425086 das Tag `embedded_rails=tram`. [sidetracks-graph.js](../src/network/sidetracks-graph.js) ergänzt die Asphaltfläche zur Laufzeit. `build-traffic.py` legt grundsätzlich keine Fahrspuren auf Gleise. Die Spur stadteinwärts auf der Moltkestraße steht deshalb gesondert in [street-tracks.js](../src/world/traffic/street-tracks.js). Autos halten dort Abstand zur Bahn. Das Gleis stadtauswärts bleibt für Autos gesperrt. Die Markierungen sind nach einem Luftbild geschätzt.

Die Weinweg-Unterführung ist aus den OSM-Gleisen 98241445 und 98241447 abgeleitet. Ihre Gleishöhe und die Rampen sind geschätzt, da das Höhenraster dort die Straße über den Gleisen erfasst.

An der Autobahnbrücke vor Untermühlstraße gleicht [durlach-underpass.js](../src/world/roads/durlach-underpass.js) das geschätzte Profil der abgesenkten Fahrbahn und des Geländes zur Laufzeit an. Die Anpassung wird auch nach einem Neuimport angewendet.

Zwischen Knielinger Allee und Haus Bethlehem liegen S1 und S11 im Einschnitt. [build-nordstadt-cutting.py](build-nordstadt-cutting.py) übernimmt dort Gleise, Gelände und Brücken aus DGM1 und DOM1 des LGL. Führe es nach [build-ground.py](build-ground.py) aus. Das Skript gleicht die Enden an die vorhandenen Höhen an und darf deshalb nur auf frisch erzeugte oder eingecheckte Daten angewendet werden, nicht auf sein eigenes Ergebnis. Die Stützwände am Tunnel unter der Franz-Lust-Straße ergänzt [walled-cuttings.js](../src/world/tunnels/walled-cuttings.js) zur Laufzeit.

Für die Unterführung zwischen Neureut-Kirchfeld und Eggenstein Süd macht [build-neureut-underpass.py](build-neureut-underpass.py) dasselbe, mit denselben Voraussetzungen. OSM enthält dort einzelne Brücken der L 605 statt eines Tunnels. Der gemeinsame Deckel steht deshalb als `DECKS` in [build-line-tunnels.py](build-line-tunnels.py).

Zwischen Entenfang und Kühler Krug ergänzt [kuehler-krug-woods.js](../src/world/terrain/kuehler-krug-woods.js) Baumkarten auf der B10-Seite. Wege, Gewässer und Sportflächen bleiben anhand der importierten Straßendaten frei.

Das aktive [OSM-Gleis 1230923510](https://www.openstreetmap.org/way/1230923510/history/9) zwischen Rastatt und Haueneberstein trägt noch ein veraltetes `construction:railway`-Tag. Die Importe berücksichtigen es trotzdem. Version 9 vom 4. Dezember 2026 liefert das Limit von 160 km/h für 27 neue Teilstücke. Nach einem Gleisimport auch `build-speeds.py` mit denselben Auszügen ausführen. Sein Höhenprofil im aktuellen Datenstand ist vom parallelen Gleis abgeleitet; ein vollständiger Höhenimport ersetzt diese Schätzung.

### Mauern in Hagsfeld und Friedrichstal

Zwischen Hagsfeld Jenaer Straße und Hagsfeld Bahnhof stehen Mauern und Schallschutzwände zwischen der Straßenbahn und der Rheintalbahn. [build-roads.py](build-roads.py) lässt Mauern neben Gleisen weg. [build-track-walls.py](build-track-walls.py) übernimmt sie aus einer Overpass-Abfrage in `src/data/track-walls.json`. Wo in OSM die Höhe fehlt, nimmt das Spiel 2,5 m an.

Die Reihe `railway` steht jenseits der Rheintalbahn. Das Spiel zeigt sie verwittert und bewachsen. In Hagsfeld ist sie weiß, auch wenn in OSM eine andere Farbe steht. Vor der Beuthener Straße folgt eine hohe Hecke (`hedges`). Sie fehlt in OSM, darum führt das Skript die Linie der Mauer parallel zum Gleis fort. In Friedrichstal gelten die Farben aus OSM. Dort gibt es außerdem die Reihe `tram` auf der anderen Seite der Straßenbahn.

### Wendeschleifen für Kurzläufer

`node scripts/build-short-loops.mjs` erzeugt `src/data/short-loops.json` aus dem aufbereiteten OSM-Gleisnetz und den Strecken in `src/data/rail-data.json`. Die Vorzeichen der Gleisnummern im Skript geben die Fahrtrichtung im Graphen an. Nach einem neuen Import von `sidetracks-data.json` können sich die Nummern ändern. Prüfe dann die Fahrwege und Haltepunkte. Der Import prüft die Weichenverbindungen und die Lage der Bahnsteige. Mit `node --test tests/short-loops.test.mjs` prüfst du die Fahrt durch die Schleifen.

### Bahnübergänge

[`level-crossings.json`](../src/data/level-crossings.json) enthält die Schranken, Lichtzeichen, Andreaskreuze, Umlaufsperren und Bahnübergangs-Kennzeichentafeln zwischen Neuwiesenreben und Ettlingen Stadt. Die Art der Sicherung und die Beschriftung stammen aus OSM. Die Standorte der Masten und Schranken sind aus Straßenbreite, Gehwegen und Gleisabstand berechnet und nicht vor Ort geprüft. Auch die Schließzeiten sind geschätzt.

Für einen weiteren Übergang trägst du seine OSM-Knoten in der Liste `sites` in [`build-level-crossings.mjs`](build-level-crossings.mjs) ein, je Straße oder Fußweg einen Eintrag unter `passages`. Für die Kennzeichentafeln passt du bei Bedarf `signArea` an. Danach lädst du die Daten und erzeugst die Datei neu:

```sh
node scripts/build-level-crossings.mjs --query > query.txt
curl -A osm-import/1.0 --data-urlencode "data@query.txt" https://overpass-api.de/api/interpreter -o crossings-osm.json
node scripts/build-level-crossings.mjs crossings-osm.json
```

## Abhängigkeiten pflegen

Ändere direkte Python-Abhängigkeiten in [requirements.in](requirements.in). Mit `uv pip compile --python-version 3.12 --universal --no-header --no-annotate scripts/requirements.in -o scripts/requirements.txt` erzeugst du die festgelegten Paketversionen neu. Prüfe die Installation in einer frischen Umgebung. Die CI verwendet ausschließlich [requirements.txt](requirements.txt).

## Quellenhinweise

Die Daten basieren unter anderem auf KVV GTFS, © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright) über Geofabrik, dem Liegenschaftsamt der Stadt Karlsruhe, LGL Baden-Württemberg und GeoBasis-DE / LVermGeoRP. Beim Hinzufügen einer Datenquelle ergänze im Spiel die Herkunft und die Art der Bearbeitung. Die vorhandenen Nachweise stehen in [src/ui/menus.js](../src/ui/menus.js) unter `credits()`.

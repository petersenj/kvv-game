export const contact = 'tin@tin.codes'
const repo = 'https://github.com/tinsever/kvv-game'

export const introduction = 'Ich bin Tin. In meiner Freizeit baue ich das Karlsruher Stadtbahnnetz in 3D nach. Hier kannst du deine Pendelstrecke selbst fahren oder mit 320 km/h durch Bretten rauschen.'
export const independent = 'Ein unabhängiges Fanprojekt von Tin. Kein offizielles Angebot von KVV, VBK oder AVG.'

// The same links are readable in the standalone file and on the static website.
export const projectDetails = `
  <section>
    <h2>Kontakt</h2>
    <p>Fragen, Ideen oder eine Presseanfrage? Schreib mir direkt.</p>
    <a class="address" href="mailto:${contact}">${contact}</a>
    <p>Ein Gleis liegt falsch? Wähle im Spiel <strong>Pause → Fehler hier melden</strong>. So kannst du mir die genaue Stelle mitschicken.</p>
  </section>
  <section>
    <h2>Community</h2>
    <p>Welche Station erkennst du sofort wieder? Was fehlt noch? Diskutiere mit anderen Fahrgästen und Entwicklern.</p>
    <a href="https://verkehrsforum-karlsruhe.de/threads/virtuell-durch-karlsruhe-fahren.937/" target="_blank" rel="noopener">Verkehrsforum Karlsruhe</a>
    <a href="https://www.reddit.com/r/karlsruhe/s/uoYzniKqDk" target="_blank" rel="noopener">r/karlsruhe auf Reddit</a>
  </section>
  <section>
    <h2>Mitmachen</h2>
    <p>Du kennst eine Strecke besonders gut oder möchtest am Code mitarbeiten? Auf GitHub findest du offene Aufgaben und die Anleitung für den lokalen Start.</p>
    <a href="${repo}/issues" target="_blank" rel="noopener">Fehler und Wünsche</a>
    <a href="${repo}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">Am Simulator mitarbeiten</a>
  </section>
  <section>
    <h2>Presse</h2>
    <p>Wie der Simulator in Karlsruhe ankommt und was der KVV dazu sagt, hat Julia Bruns für ka-news.de aufgeschrieben.</p>
    <a href="https://www.ka-news.de/karlsruhe/verkehr/karlsruher-strassenbahn-gibt-es-nun-als-simulator-weichen-stellen-und-durch-den-stadtbehantunnel-hetzen-115903076" target="_blank" rel="noopener">Artikel bei ka-news.de</a>
  </section>
  <section>
    <h2>Wie die Stadt entsteht</h2>
    <p>Three.js zeichnet die Welt im Browser. Offene KVV-Fahrpläne liefern die Haltestellen. Gleise und Straßen stammen aus OpenStreetMap. Für die Gebäude verwende ich amtliche 3D-Modelle und ergänze Fassaden im Spiel.</p>
    <a href="${repo}" target="_blank" rel="noopener">Quellcode auf GitHub</a>
  </section>
  <section>
    <h2>Danke &amp; Lizenzen</h2>
    <p>Danke an alle, die Strecken prüfen, Fehler melden oder am Simulator bauen. Der Code steht unter der MIT-Lizenz. Für Karten, Modelle und Schriften gelten eigene Lizenzen.</p>
    <a href="${repo}/graphs/contributors" target="_blank" rel="noopener">Mitwirkende</a>
    <a href="${repo}#lizenz-und-datenquellen" target="_blank" rel="noopener">Datenquellen und Lizenzen</a>
  </section>`

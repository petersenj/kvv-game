<div id="loader" data-page="{path}" data-route="{route}">
  <picture id="rail-art">
    <source media="(orientation: portrait)" srcset="{portrait}">
    <img alt="{alt}" src="{cover}" fetchpriority="high">
  </picture>
  <div id="rail-panel">
    <div id="rail-reading">
      <span id="loadText" role="status">Streckennetz wird geladen</span>
      <span id="rail-percent" aria-hidden="true">0 %</span>
    </div>
    <div id="rail-progress" role="progressbar" aria-label="Spiel laden" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100">
      <i></i><i></i><i></i><i></i><i></i>
    </div>
    <noscript>Bitte aktiviere JavaScript, um zu fahren.</noscript>
    <button id="rail-retry" type="button" hidden>Erneut versuchen</button>
    <div id="rail-foot">
      <a href="/info" target="_blank" rel="noopener">Info &amp; Kontakt ↗</a>
      <span>Unabhängiges Fanprojekt</span>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-Mitwirkende</a>
    </div>
  </div>
</div>

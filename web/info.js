import {fanSign} from '../src/ui/wayfinding.js'
import {independent, introduction, projectDetails} from '../src/ui/project-info.js'

// Render at build time so contact stays available without JavaScript or WebGL.
export function infoPage({cover, alt, style}) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Info &amp; Kontakt · Stadtbahn Karlsruhe</title>
<meta name="description" content="Kontakt mit Tin, Mitmachen und Datenquellen für den unabhängigen 3D-Fahrsimulator Stadtbahn Karlsruhe.">
<meta name="theme-color" content="#101f2c">
<link rel="canonical" href="https://kvv.tin.codes/info">
<meta property="og:image" content="https://kvv.tin.codes${cover}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${style}">
</head>
<body>
<header><nav aria-label="Spiel">${fanSign}<span>Stadtbahn Karlsruhe</span><a href="/">Zum Spiel <span aria-hidden="true">→</span></a></nav></header>
<main>
  <div class="intro">
    <div><h1>Über das Projekt</h1><p>${introduction}</p></div>
    <figure><img src="${cover}" alt="${alt}" width="1600" height="900">
      <figcaption>Karlsruhe Hbf · Bahnhofsvorplatz</figcaption></figure>
  </div>
  <div class="directory">${projectDetails}</div>
</main>
<footer><span>${independent}</span><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap-Mitwirkende</a></footer>
</body>
</html>`
}

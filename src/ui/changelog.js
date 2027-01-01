import { $ } from './ui.js'

export function openChangelog(show, pause) {
  show('Was ist neu?', '<div id="changelog"></div><button id="back">Zurück zum Pausenmenü</button>')
  const changes = $('changelog')
  const days = new Map()
  for (const {date, text} of __CHANGELOG__) {
    if (!days.has(date)) {
      const day = document.createElement('time')
      day.dateTime = date
      day.textContent = date.split('-').reverse().join('.')
      const list = document.createElement('ul')
      changes.append(day, list)
      days.set(date, list)
    }
    const item = document.createElement('li')
    item.textContent = text
    days.get(date).append(item)
  }
  $('back').onclick = pause
}

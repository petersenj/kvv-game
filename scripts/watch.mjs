// A fresh process reloads all network and survey inputs on every rebuild.
import {spawn} from 'node:child_process'
import {watch} from 'node:fs'

let running = false
let pending = false
let timer

function rebuild() {
  if (running) {
    pending = true
    return
  }
  running = true
  const child = spawn(process.execPath, ['build.mjs', '--inspect'], {stdio: 'inherit'})
  child.on('error', error => console.error(error.message))
  child.on('close', code => {
    running = false
    if (code) console.error('Build fehlgeschlagen. Warte auf die nächste Änderung.')
    if (pending) {
      pending = false
      rebuild()
    }
  })
}

watch('src', {recursive: true}, () => {
  clearTimeout(timer)
  timer = setTimeout(rebuild, 160)
})
console.log('Beobachte src/. Öffne dist/inspect/index.html und lade die Seite nach dem Build neu.')
rebuild()

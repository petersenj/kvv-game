import {writeFile} from 'node:fs/promises'

// Keep the deployment marker out of the game archives. Both build systems
// provide the full revision, including when a release has no game changes.
const sha = process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Commit-ID für die Veröffentlichung fehlt.')
await writeFile(new URL('public/version.txt', import.meta.url), sha + '\n', {flag: 'wx'})

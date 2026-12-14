// A new version marker can reach a CDN location before all of its HTML pages.
// Retry only failed paths. Every successful response must pass the same checks.
export async function verifyFiles(files, verify, beforeRetry) {
  let pending = [...files]
  let errors = []
  for (const delay of [0, 5, 15, 30, 60]) {
    if (delay) await beforeRetry(delay, pending.length)
    errors = []
    async function run() {
      while (pending.length) {
        const file = pending.shift()
        try {
          await verify(file)
        } catch (error) {
          errors.push([file, error.message.slice(0, 125)])
        }
      }
    }
    await Promise.all(Array.from({length: 4}, run))
    if (!errors.length || !beforeRetry) break
    pending = errors.map(([file]) => file)
  }
  return errors
}

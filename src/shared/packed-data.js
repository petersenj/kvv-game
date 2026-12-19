import {unzlibSync} from 'fflate'

// Older browsers and Node 22 provide atob but not Uint8Array.fromBase64.
// Copy into a single typed array even for multi-megabyte survey records.
export function decodeBase64(encoded) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(encoded)
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function inflateBytes(encoded) {
  return unzlibSync(decodeBase64(encoded))
}

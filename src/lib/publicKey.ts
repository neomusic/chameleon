import { io } from './io'
import { expandHome } from './paths'

/** `<type> <blob> <comment>` → `{ type, blob }`, or undefined if unreadable. */
export async function readPublicKey(
  path: string | undefined
): Promise<{ type: string; blob: string } | undefined> {
  if (!path) return undefined
  try {
    const [type, blob] = (await io().readText(expandHome(path))).trim().split(/\s+/)
    return type && blob ? { type, blob } : undefined
  } catch {
    return undefined
  }
}

export async function readPublicKeyBlob(path: string | undefined): Promise<string | undefined> {
  return (await readPublicKey(path))?.blob
}

/** OpenSSH SHA256 fingerprint: sha256 of the raw blob, base64, unpadded. */
export async function fingerprintOf(blob: string): Promise<string> {
  const raw = Uint8Array.from(atob(blob), (char) => char.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256', raw)
  return `SHA256:${btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=+$/, '')}`
}

import { io } from './io'
import { expandHome } from './paths'

export const readPublicKey = async (
  path: string | undefined
): Promise<{ type: string; blob: string } | undefined> => {
  if (!path) return undefined
  try {
    const [type, blob] = (await io().readText(expandHome(path))).trim().split(/\s+/)
    return type && blob ? { type, blob } : undefined
  } catch {
    return undefined
  }
}

export const readPublicKeyBlob = async (path: string | undefined): Promise<string | undefined> => {
  return (await readPublicKey(path))?.blob
}

export const fingerprintOf = async (blob: string): Promise<string> => {
  const raw = Uint8Array.from(atob(blob), (char) => char.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256', raw)
  return `SHA256:${btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=+$/, '')}`
}

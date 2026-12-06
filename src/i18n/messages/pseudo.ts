import en from './en'

const ACCENTS: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú'
}

const pseudoizeText = (text: string): string => {
  let out = ''
  let letterIndex = 0
  for (const ch of text) {
    const accented = ACCENTS[ch] ?? ch
    out += accented
    if (/[a-zA-Z]/.test(ch)) {
      if (letterIndex % 3 === 0) out += accented
      letterIndex += 1
    }
  }
  return out
}

const pseudoizeMessage = (message: string): string => {
  let result = ''
  let plain = ''
  let depth = 0
  let i = 0

  const flush = (): void => {
    result += pseudoizeText(plain)
    plain = ''
  }

  while (i < message.length) {
    const ch = message[i] as string
    if (ch === '{') {
      if (depth === 0) flush()
      depth += 1
      result += ch
      i += 1
      continue
    }
    if (ch === '}') {
      depth = Math.max(0, depth - 1)
      result += ch
      i += 1
      continue
    }
    if (depth > 0) {
      result += ch
      i += 1
      continue
    }
    if (ch === '<') {
      const close = message.indexOf('>', i)
      if (close === -1) {
        plain += ch
        i += 1
        continue
      }
      flush()
      result += message.slice(i, close + 1)
      i = close + 1
      continue
    }
    plain += ch
    i += 1
  }
  flush()
  return result
}

const pseudo: Record<keyof typeof en, string> = Object.fromEntries(
  Object.entries(en).map(([id, message]) => [id, pseudoizeMessage(message)])
) as Record<keyof typeof en, string>

export default pseudo

/**
 * Path helpers as pure string functions.
 *
 * The logic in src/lib runs inside the webview, where `node:path` does not
 * exist, so these replace the handful of helpers that were used. Only POSIX
 * paths matter here: this app is macOS-only by nature.
 */

export function joinPath(...parts: string[]): string {
  return normalizePath(
    parts
      .filter((part) => part !== '')
      .join('/')
  )
}

/** Collapses `//`, resolves `.` and `..`, keeps a leading slash. */
export function normalizePath(input: string): string {
  const absolute = input.startsWith('/')
  const stack: string[] = []

  for (const segment of input.split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      if (stack.length > 0 && stack[stack.length - 1] !== '..') stack.pop()
      else if (!absolute) stack.push('..')
      continue
    }
    stack.push(segment)
  }

  const joined = stack.join('/')
  if (absolute) return `/${joined}`
  return joined || '.'
}

export function basename(path: string): string {
  const trimmed = path.replace(/\/+$/, '')
  return trimmed.slice(trimmed.lastIndexOf('/') + 1)
}

export function extname(path: string): string {
  const name = basename(path)
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot)
}

export function dirname(path: string): string {
  const trimmed = path.replace(/\/+$/, '')
  const index = trimmed.lastIndexOf('/')
  if (index === -1) return '.'
  if (index === 0) return '/'
  return trimmed.slice(0, index)
}

export const joinPath = (...parts: string[]): string => {
  return normalizePath(
    parts
      .filter((part) => part !== '')
      .join('/')
  )
}

export const normalizePath = (input: string): string => {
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

export const basename = (path: string): string => {
  const trimmed = path.replace(/\/+$/, '')
  return trimmed.slice(trimmed.lastIndexOf('/') + 1)
}

export const extname = (path: string): string => {
  const name = basename(path)
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? '' : name.slice(dot)
}

export const dirname = (path: string): string => {
  const trimmed = path.replace(/\/+$/, '')
  const index = trimmed.lastIndexOf('/')
  if (index === -1) return '.'
  if (index === 0) return '/'
  return trimmed.slice(0, index)
}

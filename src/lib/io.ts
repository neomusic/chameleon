import type { Io } from '@models/io'

let current: Io | undefined
let home = ''

export const initIo = async (adapter: Io): Promise<void> => {
  current = adapter
  home = await adapter.homeDir()
}

export const io = (): Io => {
  if (!current) throw new Error('initIo() has not been called yet')
  return current
}

export const homeDir = (): string => {
  if (!home) throw new Error('initIo() has not been called yet')
  return home
}

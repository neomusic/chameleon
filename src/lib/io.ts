export interface RunResult {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

export interface DirEntry {
  name: string
  isDirectory: boolean
}

export interface Io {
  homeDir(): Promise<string>
  readText(path: string): Promise<string>
  readDir(path: string): Promise<DirEntry[]>
  exists(path: string): Promise<boolean>
  writeText(path: string, content: string, mode?: number): Promise<void>
  removeFile(path: string): Promise<void>
  run(
    command: string,
    args: string[],
    options?: { timeoutMs?: number; cwd?: string; env?: Record<string, string> }
  ): Promise<RunResult>
  fetchText(url: string, timeoutMs?: number): Promise<string | undefined>
}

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

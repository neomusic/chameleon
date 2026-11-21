/**
 * Everything the logic needs from the outside world, behind one interface.
 *
 * Two implementations exist: ioTauri.ts talks to the Rust side (the real app)
 * and ioNode.ts uses node:fs and child_process (the terminal self-test). The
 * logic modules import nothing but this, which is what lets the same code run
 * in a webview and under tsx.
 */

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
  /** Absolute home directory, resolved once at startup. */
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

/** Installs the adapter and caches the home directory. Call once at startup. */
export async function initIo(adapter: Io): Promise<void> {
  current = adapter
  home = await adapter.homeDir()
}

export function io(): Io {
  if (!current) throw new Error('initIo() has not been called yet')
  return current
}

export function homeDir(): string {
  if (!home) throw new Error('initIo() has not been called yet')
  return home
}

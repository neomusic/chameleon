import { invoke } from '@tauri-apps/api/core'
import { COMMAND_TIMEOUT_MS, FETCH_TIMEOUT_MS } from '@config/timeouts'
import type { DirEntry, RunResult } from '@models/io'
import type { Io } from './io'

export const tauriIo: Io = {
  homeDir: () => invoke<string>('home_dir'),
  readText: (path) => invoke<string>('read_text', { path }),
  readDir: (path) => invoke<DirEntry[]>('read_dir', { path }),
  exists: (path) => invoke<boolean>('path_exists', { path }),
  writeText: (path, content, mode) => invoke<void>('write_text', { path, content, mode }),
  removeFile: (path) => invoke<void>('remove_file', { path }),
  run: (command, args, options = {}) =>
    invoke<RunResult>('run_command', {
      command,
      args,
      timeoutMs: options.timeoutMs ?? COMMAND_TIMEOUT_MS,
      cwd: options.cwd ?? null,
      env: options.env ?? null
    }),
  async fetchText(url, timeoutMs = FETCH_TIMEOUT_MS) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      return response.ok ? await response.text() : undefined
    } catch {
      return undefined
    }
  }
}

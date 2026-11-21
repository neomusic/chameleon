import { invoke } from '@tauri-apps/api/core'
import type { DirEntry, Io, RunResult } from './io'

/**
 * The real adapter. Every call crosses into Rust, which is where the
 * allowlists live: the command set and the path boundary are enforced there,
 * not here, so the webview cannot widen them.
 */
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
      timeoutMs: options.timeoutMs ?? 10_000,
      cwd: options.cwd ?? null,
      env: options.env ?? null
    }),
  async fetchText(url, timeoutMs = 8_000) {
    // Plain webview fetch: the CSP in tauri.conf.json limits it to the two
    // hosts the key checks need, so no HTTP plugin is involved.
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      return response.ok ? await response.text() : undefined
    } catch {
      return undefined
    }
  }
}

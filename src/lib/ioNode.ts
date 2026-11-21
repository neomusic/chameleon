import { spawn } from 'node:child_process'
import { access, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname } from 'node:path'
import type { DirEntry, Io, RunResult } from './io'

/**
 * Node adapter for the terminal harnesses. Mirrors the Rust side including the
 * PATH fix-up, but not its allowlists: those guard the app, and a script run by
 * the user already has the user's reach.
 */
const EXTRA_PATH = ['/opt/homebrew/bin', '/usr/local/bin', `${homedir()}/.local/bin`]

export const nodeIo: Io = {
  homeDir: () => Promise.resolve(homedir()),

  readText: (path) => readFile(path, 'utf8'),

  async readDir(path) {
    const entries = await readdir(path, { withFileTypes: true })
    return entries.map((entry): DirEntry => ({ name: entry.name, isDirectory: entry.isDirectory() }))
  },

  async exists(path) {
    try {
      await access(path)
      return true
    } catch {
      return false
    }
  },

  async writeText(path, content, mode) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content, { encoding: 'utf8', ...(mode === undefined ? {} : { mode }) })
  },

  removeFile: (path) => unlink(path),

  run(command, args, options = {}) {
    const { timeoutMs = 10_000, cwd, env } = options
    const path = [
      ...EXTRA_PATH.filter((dir) => !(process.env.PATH ?? '').split(':').includes(dir)),
      ...(process.env.PATH ?? '').split(':')
    ].join(':')

    return new Promise<RunResult>((resolve) => {
      const child = spawn(command, args, {
        cwd,
        shell: false,
        env: { ...process.env, ...env, PATH: path }
      })

      let stdout = ''
      let stderr = ''
      let timedOut = false
      let settled = false

      const timer = setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, timeoutMs)

      const settle = (code: number | null): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve({ code, stdout, stderr, timedOut })
      }

      child.stdout?.on('data', (chunk) => {
        stdout += String(chunk)
      })
      child.stderr?.on('data', (chunk) => {
        stderr += String(chunk)
      })
      child.on('error', (error) => {
        stderr += error.message
        settle(null)
      })
      child.on('close', settle)
      child.stdin?.end()
    })
  },

  async fetchText(url, timeoutMs = 8_000) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      return response.ok ? await response.text() : undefined
    } catch {
      return undefined
    }
  }
}

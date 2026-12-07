import { z } from 'zod'

export const runResultSchema = z.object({
  code: z.number().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  timedOut: z.boolean()
})
export type RunResult = z.infer<typeof runResultSchema>

export const dirEntrySchema = z.object({
  name: z.string(),
  isDirectory: z.boolean()
})
export type DirEntry = z.infer<typeof dirEntrySchema>

// A behavioral port (every member is a method), not data - nothing for zod
// to validate.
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

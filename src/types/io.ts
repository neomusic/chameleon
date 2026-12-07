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

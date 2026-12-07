import { z } from 'zod'

export const gitConfigEntrySchema = z.object({
  section: z.string(),
  key: z.string(),
  value: z.string()
})
export type GitConfigEntry = z.infer<typeof gitConfigEntrySchema>

export const sshHostBlockSchema = z.object({
  patterns: z.array(z.string()),
  options: z.record(z.string(), z.string())
})
export type SshHostBlock = z.infer<typeof sshHostBlockSchema>

export const spliceResultSchema = z.object({
  content: z.string(),
  replaced: z.boolean()
})
export type SpliceResult = z.infer<typeof spliceResultSchema>

export const regionSplitSchema = z.object({
  head: z.string(),
  tail: z.string(),
  hadRegion: z.boolean()
})
export type RegionSplit = z.infer<typeof regionSplitSchema>

export const absorbResultSchema = z.object({
  content: z.string(),
  absorbed: z.array(z.string())
})
export type AbsorbResult = z.infer<typeof absorbResultSchema>

export interface ConsumedBody {
  end: number
  body: string[]
  trailing: string[]
}

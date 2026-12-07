import { z } from 'zod'
import { msgSchema } from './message'

export const filePlanSchema = z.object({
  path: z.string(),
  confined: z.boolean(),
  before: z.string(),
  after: z.string(),
  diff: z.string(),
  changed: z.boolean(),
  absorbed: z.array(z.string())
})
export type FilePlan = z.infer<typeof filePlanSchema>

export const backupEntrySchema = z.object({
  path: z.string(),
  backup: z.string(),
  existed: z.boolean(),
  removed: z.boolean()
})
export type BackupEntry = z.infer<typeof backupEntrySchema>

export const backupIndexSchema = z.object({
  id: z.string(),
  when: z.string(),
  entries: z.array(backupEntrySchema)
})
export type BackupIndex = z.infer<typeof backupIndexSchema>

export const applyOutcomeSchema = z.object({
  written: z.array(z.string()),
  removed: z.array(z.string()),
  backupId: z.string(),
  backupDir: z.string()
})
export type ApplyOutcome = z.infer<typeof applyOutcomeSchema>

export const generatePlanSchema = z.object({
  files: z.array(filePlanSchema),
  blockers: z.array(msgSchema),
  orphans: z.array(z.string())
})
export type GeneratePlan = z.infer<typeof generatePlanSchema>

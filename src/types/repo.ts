import { z } from 'zod'

export const RepoChangeKind = { Remote: 'remote', Identity: 'identity' } as const
export const repoChangeKindSchema = z.nativeEnum(RepoChangeKind)
export type RepoChangeKind = z.infer<typeof repoChangeKindSchema>

export const repoChangeSchema = z.object({
  kind: repoChangeKindSchema,
  name: z.string(),
  from: z.string(),
  to: z.string(),
  tag: z.string(),
  writable: z.boolean()
})
export type RepoChange = z.infer<typeof repoChangeSchema>

export const repoRowSchema = z.object({
  path: z.string(),
  identityId: z.string().optional(),
  identityEmail: z.string().optional(),
  changes: z.array(repoChangeSchema)
})
export type RepoRow = z.infer<typeof repoRowSchema>

export const strandedRemoteSchema = z.object({
  repo: z.string(),
  remote: z.string(),
  url: z.string(),
  host: z.string()
})
export type StrandedRemote = z.infer<typeof strandedRemoteSchema>

export const repoScanSchema = z.object({
  rows: z.array(repoRowSchema),
  stranded: z.array(strandedRemoteSchema),
  withoutRule: z.array(z.string()),
  alignedCount: z.number(),
  skippedCount: z.number()
})
export type RepoScan = z.infer<typeof repoScanSchema>

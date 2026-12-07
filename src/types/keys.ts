import { z } from 'zod'

export const SshKeyAlgorithm = { Ed25519: 'Ed25519', Rsa4096: 'RSA4096' } as const
export const sshKeyAlgorithmSchema = z.nativeEnum(SshKeyAlgorithm)
export type SshKeyAlgorithm = z.infer<typeof sshKeyAlgorithmSchema>

export const agentKeySchema = z.object({
  type: z.string(),
  blob: z.string(),
  comment: z.string(),
  fingerprint: z.string(),
  usedBy: z.string().optional()
})
export type AgentKey = z.infer<typeof agentKeySchema>

export const diskKeySchema = z.object({
  path: z.string(),
  isPrivate: z.boolean(),
  fingerprint: z.string().optional(),
  trackedInRepo: z.string().optional()
})
export type DiskKey = z.infer<typeof diskKeySchema>

export const createdKeySchema = z.object({
  title: z.string(),
  vault: z.string(),
  publicKey: z.string(),
  fingerprint: z.string()
})
export type CreatedKey = z.infer<typeof createdKeySchema>

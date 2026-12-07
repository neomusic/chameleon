import { z } from 'zod'
import { msgSchema } from './message'

export const OnePasswordReason = {
  NotInstalled: 'not-installed',
  NotConfigured: 'not-configured',
  Timeout: 'timeout'
} as const
export const onePasswordReasonSchema = z.nativeEnum(OnePasswordReason)
export type OnePasswordReason = z.infer<typeof onePasswordReasonSchema>

export const onePasswordStateSchema = z.discriminatedUnion('available', [
  z.object({ available: z.literal(true), account: z.string() }),
  z.object({ available: z.literal(false), reason: onePasswordReasonSchema, hint: msgSchema })
])
export type OnePasswordState = z.infer<typeof onePasswordStateSchema>

export const sshKeysEntrySchema = z.object({
  vault: z.string().optional(),
  item: z.string().optional()
})
export type SshKeysEntry = z.infer<typeof sshKeysEntrySchema>

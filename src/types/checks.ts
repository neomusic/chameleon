import { z } from 'zod'
import { msgSchema } from './message'

export const CheckStatus = { Ok: 'ok', Warn: 'warn', Fail: 'fail', Skip: 'skip' } as const
export const checkStatusSchema = z.nativeEnum(CheckStatus)
export type CheckStatus = z.infer<typeof checkStatusSchema>

export const NoticeKind = { Ok: 'ok', Warn: 'warn', Fail: 'fail' } as const
export const noticeKindSchema = z.nativeEnum(NoticeKind)
export type NoticeKind = z.infer<typeof noticeKindSchema>

export const checkSchema = z.object({
  id: z.string(),
  title: msgSchema,
  status: checkStatusSchema,
  detail: msgSchema,
  fix: msgSchema.optional(),
  profileId: z.string().optional()
})
export type Check = z.infer<typeof checkSchema>

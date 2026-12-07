import { z } from 'zod'
import type { MessageId } from '@i18n/ids'

export interface Msg {
  id: MessageId
  values?: Record<string, string | number | Msg>
}

// MessageId is a closed union generated from the message catalog; zod can't
// enumerate it without importing every locale, so the id field is typed but
// not runtime-checked.
export const msgSchema: z.ZodType<Msg> = z.lazy(() =>
  z.object({
    id: z.custom<MessageId>(),
    values: z.record(z.string(), z.union([z.string(), z.number(), msgSchema])).optional()
  })
)

export interface CustomIssueParams {
  id: MessageId
  values?: Record<string, string | number | Msg>
}

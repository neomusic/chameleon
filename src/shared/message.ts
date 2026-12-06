import type { IntlShape } from 'react-intl'
import type { MessageId } from '@i18n/ids'

export interface Msg {
  id: MessageId
  values?: Record<string, string | number | Msg>
}

export const formatMsg = (intl: IntlShape, msg: Msg): string => {
  const values: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(msg.values ?? {})) {
    values[key] = typeof value === 'object' ? formatMsg(intl, value) : value
  }
  return intl.formatMessage({ id: msg.id }, values)
}

export class LocalizedError extends Error {
  readonly msg: Msg

  constructor(msg: Msg, fallback: string) {
    super(fallback)
    this.name = 'LocalizedError'
    this.msg = msg
  }
}

export const messageOf = (error: unknown): Msg => {
  if (error instanceof LocalizedError) return error.msg
  return {
    id: 'error.raw',
    values: { message: error instanceof Error ? error.message : String(error) }
  }
}

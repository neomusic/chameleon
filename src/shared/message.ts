import type { IntlShape } from 'react-intl'
import { mapValues } from 'radash'
import type { Msg } from '@models/message'

export const formatMsg = (intl: IntlShape, msg: Msg): string => {
  const values = mapValues(msg.values ?? {}, (value) =>
    typeof value === 'object' ? formatMsg(intl, value) : value
  )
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

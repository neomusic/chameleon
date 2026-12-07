import { CheckStatus } from '@models/checks'
import type { IconName } from '../app/icons'

export const STATUS_ICON: Record<CheckStatus, IconName> = {
  [CheckStatus.Ok]: 'check',
  [CheckStatus.Warn]: 'warn',
  [CheckStatus.Fail]: 'alert',
  [CheckStatus.Skip]: 'info'
}

export const STATUS_MESSAGE_ID = {
  [CheckStatus.Ok]: 'status.ok',
  [CheckStatus.Warn]: 'status.warn',
  [CheckStatus.Fail]: 'status.fail',
  [CheckStatus.Skip]: 'status.skip'
} as const

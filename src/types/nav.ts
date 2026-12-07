import type { MessageId } from '@i18n/ids'
import type { IconName } from '../app/icons'

// Static app configuration, never parsed from disk/IPC — no runtime
// validation value.
export interface NavItem {
  path: string
  labelId: MessageId
  icon: IconName
}

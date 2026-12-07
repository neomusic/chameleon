import type { MessageId } from '@i18n/ids'

// Static app configuration, never parsed from disk/IPC — no runtime
// validation value, and Record<MessageId, string> needs every message key
// present, which zod can't express without losing that exhaustiveness check.
export interface LocaleDef {
  code: string
  nativeName: string
  messages: Record<MessageId, string>
}

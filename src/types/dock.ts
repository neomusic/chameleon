import type { IconName } from '../app/icons'

// Built in-memory from NAV + app state, never parsed from disk/IPC — no
// runtime validation value.
export interface DockEntry {
  to: string
  label: string
  icon: IconName
  badge?: { value: number; accent?: boolean }
}

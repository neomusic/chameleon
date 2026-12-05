import type { IconName } from './icons'

export interface NavItem {
  path: string
  label: string
  icon: IconName
}

export const NAV: readonly NavItem[] = [
  { path: '/folders', label: 'Folders', icon: 'folder' },
  { path: '/keys', label: 'Keys', icon: 'key' },
  { path: '/repos', label: 'Repositories', icon: 'branch' },
  { path: '/doctor', label: 'Doctor', icon: 'shield' },
  { path: '/changes', label: 'Changes', icon: 'pencil' }
]

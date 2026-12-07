import type { NavItem } from '@models/nav'

export const NAV: readonly NavItem[] = [
  { path: '/folders', labelId: 'nav.folders', icon: 'folder' },
  { path: '/keys', labelId: 'nav.keys', icon: 'key' },
  { path: '/repos', labelId: 'nav.repos', icon: 'branch' },
  { path: '/doctor', labelId: 'nav.doctor', icon: 'shield' },
  { path: '/changes', labelId: 'nav.changes', icon: 'pencil' },
  { path: '/settings', labelId: 'nav.settings', icon: 'cog' }
]

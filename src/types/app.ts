import type { AgentKey, DiskKey } from './keys'
import type { ImportedKey, Manifest, Profile } from './manifest'
import type { Msg } from './message'
import type { Check } from './checks'
import type { GeneratePlan, ApplyOutcome, BackupIndex } from './apply'
import type { OnePasswordState } from './onepassword'
import type { RepoScan } from './repo'

// React context value and local component state - function-bearing/UI-local,
// never crosses a boundary, so no zod schema.
export interface EditingState {
  index: number
  draft: Profile
}

export interface AppStateValue {
  manifest: Manifest | undefined
  setManifest: (manifest: Manifest) => void
  notes: Msg[]
  checks: Check[]
  plan: GeneratePlan | undefined
  agent: AgentKey[]
  disk: DiskKey[]
  onePassword: OnePasswordState | undefined
  refreshKeys: () => void
  scan: RepoScan | undefined
  scanError: Msg | undefined
  runScan: () => void
  backups: BackupIndex[]
  outcome: ApplyOutcome | undefined
  applyError: Msg | undefined
  removeOrphans: boolean
  setRemoveOrphans: (value: boolean) => void
  apply: () => void
  restore: (id: string) => void
  checksBusy: boolean
  runDoctor: () => void
  fatal: Msg | undefined
  busy: Record<string, boolean>
  editing: EditingState | undefined
  setEditing: (editing: EditingState | undefined) => void
  announce: (msg: Msg) => void
  announcement: Msg | undefined
  changed: number
  failing: number
  applyDisabled: boolean
}

export interface PendingDeleteProfile {
  id: number
  profile: Profile
  index: number
}

export interface PendingDeleteKey {
  id: number
  key: ImportedKey
  index: number
}

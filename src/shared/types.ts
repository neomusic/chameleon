import type { Msg } from './message'
import type { Manifest } from './manifest'

export interface AgentKey {
  type: string
  blob: string
  comment: string
  fingerprint: string
  usedBy?: string
}

export interface DiskKey {
  path: string
  isPrivate: boolean
  fingerprint?: string
  trackedInRepo?: string
}

export type OnePasswordState =
  | { available: true; account: string }
  | { available: false; reason: 'not-installed' | 'not-configured' | 'timeout'; hint: Msg }

export interface RepoChange {
  kind: 'remote' | 'identity'
  name: string
  from: string
  to: string
  tag: string
  writable: boolean
}

export interface RepoRow {
  path: string
  identityId?: string
  identityEmail?: string
  changes: RepoChange[]
}

export interface StrandedRemote {
  repo: string
  remote: string
  url: string
  host: string
}

export interface RepoScan {
  rows: RepoRow[]
  stranded: StrandedRemote[]
  withoutRule: string[]
  alignedCount: number
  skippedCount: number
}

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip'

export interface Check {
  id: string
  title: Msg
  status: CheckStatus
  detail: Msg
  fix?: Msg
  profileId?: string
}

export interface FilePlan {
  path: string
  confined: boolean
  before: string
  after: string
  diff: string
  changed: boolean
  absorbed: string[]
}

export interface BackupEntry {
  path: string
  backup: string
  existed: boolean
  removed: boolean
}

export interface BackupIndex {
  id: string
  when: string
  entries: BackupEntry[]
}

export interface ApplyOutcome {
  written: string[]
  removed: string[]
  backupId: string
  backupDir: string
}

export interface GeneratePlan {
  files: FilePlan[]
  blockers: Msg[]
  orphans: string[]
}

export type { Manifest }

import type { Manifest } from './manifest'

/** A key served by the 1Password SSH agent (`ssh-add -L`). */
export interface AgentKey {
  /** ssh-rsa, ssh-ed25519, … */
  type: string
  /** base64 blob, without type or comment. */
  blob: string
  /** The 1Password item title; the agent puts it in the comment field. */
  comment: string
  fingerprint: string
  /** id of the identity using it, if any. */
  usedBy?: string
}

/** A key file found on disk. Private ones are reported, never read. */
export interface DiskKey {
  path: string
  isPrivate: boolean
  fingerprint?: string
  /** Tracked by git = committed secret. */
  trackedInRepo?: string
}

/**
 * Whether the `op` CLI is usable. "Available" means configured and reachable,
 * not that a session is open: with the desktop integration a session is
 * created on demand, and the first privileged call raises a Touch ID prompt.
 */
export type OnePasswordState =
  | { available: true; account: string }
  | { available: false; reason: 'not-installed' | 'not-configured' | 'timeout'; hint: string }

/** One pending change to a repo, as reported by `git-identity --json`. */
export interface RepoChange {
  kind: 'remote' | 'identity'
  /** remote name, or the config key for identity changes. */
  name: string
  from: string
  to: string
  tag: string
  /** false for rows that are reported but never written, e.g. local overrides. */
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
  /** Repos with no matching rule: git refuses to commit there. */
  withoutRule: string[]
  alignedCount: number
  skippedCount: number
}

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip'

export interface Check {
  id: string
  title: string
  status: CheckStatus
  detail: string
  /** What to do about it, when actionable. */
  fix?: string
  /** The folder rule this check belongs to, when applicable. */
  profileId?: string
}

/** A file the generator wants to write, with its diff for preview. */
export interface FilePlan {
  path: string
  /** Whether the write is confined to a managed region of an existing file. */
  confined: boolean
  before: string
  after: string
  diff: string
  changed: boolean
  /**
   * Hand-written blocks this app now owns, which the write pulls into the
   * managed region. Non-empty only on the first apply, or after someone edits
   * the file by hand.
   */
  absorbed: string[]
}

/** One file captured in a backup set. */
export interface BackupEntry {
  path: string
  /** Flattened file name inside the backup folder. */
  backup: string
  /** False when the file did not exist: restoring means deleting it again. */
  existed: boolean
  /** True when the apply deleted this file rather than rewriting it. */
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
  /** Problems that make the plan unsafe to apply. */
  blockers: string[]
  /** ident-*.gitconfig files left behind by rules no longer in the manifest. */
  orphans: string[]
}

export type { Manifest }

import { createTwoFilesPatch } from 'diff'
import { manifestSchema, type Manifest } from '@shared/manifest'
import type { ApplyOutcome, BackupEntry, BackupIndex, FilePlan, GeneratePlan } from '@shared/types'
import { absorbIncludeIfSections, absorbSshBlocks, type AbsorbResult } from './absorb'
import { renderAllowedSigners } from './generate/allowedSigners'
import { renderGitConfig } from './generate/gitConfig'
import { renderIdentFile } from './generate/identFile'
import { renderSshConfig } from './generate/sshConfig'
import { io } from './io'
import {
  assembleAroundRegion,
  spliceManagedRegion,
  splitAroundRegion
} from './managedRegion'
import {
  assertInsideHome,
  contractHome,
  expandHome,
  identFile,
  paths
} from './paths'
import { basename, joinPath } from './pathutil'

/** Name of the file describing what a backup folder contains. */
const INDEX_FILE = 'index.json'

/**
 * Renders every file the manifest implies and diffs it against disk. Writes
 * nothing: this is what the UI shows before asking for confirmation.
 */
export async function planFiles(input: Manifest): Promise<GeneratePlan> {
  const blockers: string[] = []

  const parsed = manifestSchema.safeParse(input)
  if (!parsed.success) {
    return {
      files: [],
      orphans: [],
      blockers: parsed.error.issues.map(
        (issue) => `${issue.path.join('.') || 'manifest'}: ${issue.message}`
      )
    }
  }
  const manifest = parsed.data

  // A manifest is a plain JSON file that could have been hand-edited, so every
  // path it names is checked before it can steer a write.
  for (const profile of manifest.profiles) {
    for (const folder of profile.folders) {
      try {
        assertInsideHome(folder, `folder of rule "${profile.id}"`)
      } catch (error) {
        blockers.push((error as Error).message)
      }
    }
  }
  for (const key of manifest.keys) {
    for (const keyPath of [key.publicKeyFile, key.privateKeyFile]) {
      if (!keyPath) continue
      try {
        assertInsideHome(keyPath, `path of key "${key.label}"`)
      } catch (error) {
        blockers.push((error as Error).message)
      }
    }
  }

  const files: FilePlan[] = []

  // Everything the ssh aliases and the host locks cover: a Host block outside
  // the managed region matching one of these is ours and gets pulled in.
  const ownedHosts = new Set<string>([
    ...manifest.profiles.map((profile) => profile.alias),
    ...manifest.lockedHosts
  ])

  try {
    files.push(
      await planConfined(paths.sshConfig, renderSshConfig(manifest), (content) =>
        absorbSshBlocks(content, ownedHosts)
      )
    )
  } catch (error) {
    blockers.push(`${contractHome(paths.sshConfig)}: ${(error as Error).message}`)
  }

  try {
    files.push(
      await planConfined(paths.gitconfig, renderGitConfig(manifest), absorbIncludeIfSections)
    )
  } catch (error) {
    blockers.push(`${contractHome(paths.gitconfig)}: ${(error as Error).message}`)
  }

  for (const profile of manifest.profiles) {
    files.push(await planWholeFile(identFile(profile.id), renderIdentFile(manifest, profile)))
  }

  files.push(await planWholeFile(paths.allowedSigners, await renderAllowedSigners(manifest)))

  return { files, blockers, orphans: await findOrphans(manifest) }
}

/**
 * Writes the plan. Refuses outright if the plan has blockers: a half-applied
 * identity setup is worse than none.
 *
 * Every file that changes is copied into a timestamped backup folder first,
 * together with an index recording whether the file existed at all. That
 * distinction is what lets a restore undo a *creation* as well as an edit.
 */
export async function applyPlan(
  plan: GeneratePlan,
  options: { removeOrphans?: boolean } = {}
): Promise<ApplyOutcome> {
  if (plan.blockers.length > 0) {
    throw new Error(`refusing to write, the plan is blocked:\n  ${plan.blockers.join('\n  ')}`)
  }

  const changed = plan.files.filter((file) => file.changed)
  const orphans = options.removeOrphans === true ? plan.orphans : []
  if (changed.length === 0 && orphans.length === 0) {
    throw new Error('nothing to write: the files already match the manifest')
  }

  const id = timestamp()
  const backupDir = joinPath(paths.backupsDir, id)
  const entries: BackupEntry[] = []

  // Back everything up before touching anything, so a failure halfway through
  // still leaves a complete set to restore from rather than a partial one.
  for (const file of changed) {
    const name = flatten(file.path)
    if (file.before !== '') {
      await io().writeText(joinPath(backupDir, name), file.before)
    }
    entries.push({ path: file.path, backup: name, existed: file.before !== '', removed: false })
  }
  for (const orphan of orphans) {
    const full = expandHome(orphan)
    const name = flatten(full)
    await io().writeText(joinPath(backupDir, name), await readOrEmpty(full))
    entries.push({ path: full, backup: name, existed: true, removed: true })
  }

  const index: BackupIndex = { id, when: new Date().toISOString(), entries }
  await io().writeText(joinPath(backupDir, INDEX_FILE), `${JSON.stringify(index, null, 2)}\n`)

  const written: string[] = []
  for (const file of changed) {
    // No explicit mode: an existing file keeps its permissions and a new one
    // gets the default. These are config files the user already owns.
    await io().writeText(file.path, file.after)
    written.push(file.path)
  }

  const removed: string[] = []
  for (const orphan of orphans) {
    await io().removeFile(expandHome(orphan))
    removed.push(orphan)
  }

  return { written, removed, backupId: id, backupDir }
}

/** Backup sets on disk, newest first. */
export async function listBackups(): Promise<BackupIndex[]> {
  let dirs: string[]
  try {
    dirs = (await io().readDir(paths.backupsDir))
      .filter((entry) => entry.isDirectory)
      .map((entry) => entry.name)
  } catch {
    return []
  }

  const found: BackupIndex[] = []
  for (const dir of dirs) {
    try {
      const raw = await io().readText(joinPath(paths.backupsDir, dir, INDEX_FILE))
      found.push(JSON.parse(raw) as BackupIndex)
    } catch {
      // A folder without a readable index is not a backup worth offering.
    }
  }
  return found.sort((a, b) => b.id.localeCompare(a.id))
}

/**
 * Puts a backup back. Files that did not exist beforehand are deleted again
 * rather than left behind, so a restore really is the inverse of the apply.
 */
export async function restoreBackup(id: string): Promise<{ restored: string[]; deleted: string[] }> {
  const raw = await io().readText(joinPath(paths.backupsDir, id, INDEX_FILE))
  const index = JSON.parse(raw) as BackupIndex

  const restored: string[] = []
  const deleted: string[] = []

  for (const entry of index.entries) {
    if (!entry.existed) {
      try {
        await io().removeFile(entry.path)
        deleted.push(entry.path)
      } catch {
        // Already gone: nothing to undo.
      }
      continue
    }
    const content = await io().readText(joinPath(paths.backupsDir, id, entry.backup))
    await io().writeText(entry.path, content)
    restored.push(entry.path)
  }

  return { restored, deleted }
}

/** `/Users/me/.ssh/config` -> `.ssh_config` */
function flatten(path: string): string {
  return contractHome(path).replace(/^~\//, '').replace(/\//g, '_')
}

function timestamp(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

/**
 * A file we share with the user: hand-written blocks we now own are absorbed,
 * then only the managed region is replaced. Everything else is left alone.
 */
async function planConfined(
  path: string,
  block: string,
  absorb: (content: string) => AbsorbResult
): Promise<FilePlan> {
  const before = await readOrEmpty(path)
  const split = splitAroundRegion(before)

  if (!split.hadRegion) {
    // First time: absorb across the whole file, then place the region where it
    // will actually take effect (above any catch-all Host).
    const whole = absorb(before)
    const { content } = spliceManagedRegion(whole.content, block)
    return makePlan(path, before, ensureTrailingNewline(content), true, whole.absorbed)
  }

  // Afterwards: only the parts the user owns are absorbed, and the region is
  // replaced wholesale. Touching the region here is what used to make a second
  // apply keep shifting blank lines.
  const head = absorb(split.head)
  const tail = absorb(split.tail)
  const content = assembleAroundRegion(head.content, block, tail.content)
  return makePlan(path, before, content, true, [...head.absorbed, ...tail.absorbed])
}

function ensureTrailingNewline(content: string): string {
  return content.endsWith('\n') ? content : `${content}\n`
}

/** A file we own end to end. */
async function planWholeFile(path: string, content: string): Promise<FilePlan> {
  const before = await readOrEmpty(path)
  return makePlan(path, before, content, false, [])
}

function makePlan(
  path: string,
  before: string,
  after: string,
  confined: boolean,
  absorbed: string[]
): FilePlan {
  const label = contractHome(path)
  return {
    path,
    confined,
    before,
    after,
    absorbed,
    changed: before !== after,
    diff:
      before === after
        ? ''
        : createTwoFilesPatch(label, label, before, after, 'current', 'generated', { context: 3 })
  }
}

async function readOrEmpty(path: string): Promise<string> {
  try {
    return await io().readText(path)
  } catch {
    return ''
  }
}

/**
 * ident-*.gitconfig files whose identity no longer exists. Left alone they are
 * harmless -- nothing includes them -- but they are confusing, and a stale one
 * that gets re-referenced by hand would reintroduce an identity silently.
 */
async function findOrphans(manifest: Manifest): Promise<string[]> {
  const known = new Set(manifest.profiles.map((profile) => basename(identFile(profile.id))))
  try {
    const entries = (await io().readDir(paths.identDir)).map((entry) => entry.name)
    return entries
      .filter((entry) => /^ident-.*\.gitconfig$/.test(entry) && !known.has(entry))
      .map((entry) => contractHome(`${paths.identDir}/${entry}`))
  } catch {
    return []
  }
}

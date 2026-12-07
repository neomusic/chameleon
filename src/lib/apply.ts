import { createTwoFilesPatch } from 'diff'
import { alphabetical, tryit, unique } from 'radash'
import { getIntl } from '@i18n/intl'
import { BACKUP_INDEX_FILE } from '@config/apply'
import { formatMsg, LocalizedError, messageOf } from '@shared/message'
import type { Msg } from '@models/message'
import { msgFromIssue } from '@shared/manifest'
import { manifestSchema, type Manifest } from '@models/manifest'
import type {
  ApplyOutcome,
  BackupEntry,
  BackupIndex,
  FilePlan,
  GeneratePlan
} from '@models/apply'
import type { AbsorbResult } from '@models/git'
import { absorbIncludeIfSections, absorbSshBlocks } from './absorb'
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

export const planFiles = async (input: Manifest): Promise<GeneratePlan> => {
  const blockers: Msg[] = []

  const parsed = manifestSchema.safeParse(input)
  if (!parsed.success) {
    return { files: [], orphans: [], blockers: parsed.error.issues.map(msgFromIssue) }
  }
  const manifest = parsed.data

  // The manifest is hand-editable JSON, so every path it names is validated
  // before it can steer a write.
  for (const profile of manifest.profiles) {
    for (const folder of profile.folders) {
      try {
        assertInsideHome(folder, `folder of rule "${profile.id}"`)
      } catch (error) {
        blockers.push(messageOf(error))
      }
    }
  }
  for (const key of manifest.keys) {
    for (const keyPath of [key.publicKeyFile, key.privateKeyFile]) {
      if (!keyPath) continue
      try {
        assertInsideHome(keyPath, `path of key "${key.label}"`)
      } catch (error) {
        blockers.push(messageOf(error))
      }
    }
  }

  const files: FilePlan[] = []

  const ownedHosts = new Set(
    unique([...manifest.profiles.map((profile) => profile.alias), ...manifest.lockedHosts])
  )

  try {
    files.push(
      await planConfined(paths.sshConfig, renderSshConfig(manifest), (content) =>
        absorbSshBlocks(content, ownedHosts)
      )
    )
  } catch (error) {
    blockers.push({
      id: 'apply.blocker.inFile',
      values: { path: contractHome(paths.sshConfig), problem: messageOf(error) }
    })
  }

  try {
    files.push(
      await planConfined(paths.gitconfig, renderGitConfig(manifest), absorbIncludeIfSections)
    )
  } catch (error) {
    blockers.push({
      id: 'apply.blocker.inFile',
      values: { path: contractHome(paths.gitconfig), problem: messageOf(error) }
    })
  }

  for (const profile of manifest.profiles) {
    files.push(await planWholeFile(identFile(profile.id), renderIdentFile(manifest, profile)))
  }

  files.push(await planWholeFile(paths.allowedSigners, await renderAllowedSigners(manifest)))

  return { files, blockers, orphans: await findOrphans(manifest) }
}

export const applyPlan = async (
  plan: GeneratePlan,
  options: { removeOrphans?: boolean } = {}
): Promise<ApplyOutcome> => {
  if (plan.blockers.length > 0) {
    const intl = getIntl()
    const blockers = plan.blockers.map((blocker) => formatMsg(intl, blocker)).join('\n  ')
    throw new LocalizedError(
      { id: 'error.apply.blocked', values: { blockers } },
      `refusing to write, the plan is blocked:\n  ${blockers}`
    )
  }

  const changed = plan.files.filter((file) => file.changed)
  const orphans = options.removeOrphans === true ? plan.orphans : []
  if (changed.length === 0 && orphans.length === 0) {
    throw new LocalizedError(
      { id: 'error.apply.nothingToWrite' },
      'nothing to write: the files already match the manifest'
    )
  }

  const id = timestamp()
  const backupDir = joinPath(paths.backupsDir, id)
  const entries: BackupEntry[] = []

  for (const file of changed) {
    const name = flatten(file.path)
    if (file.before !== '') {
      await io().writeText(joinPath(backupDir, name), file.before)
    }
    // `existed` is what lets restoreBackup() undo a file creation, not just
    // a content change: a restore deletes it again instead of blanking it.
    entries.push({ path: file.path, backup: name, existed: file.before !== '', removed: false })
  }
  for (const orphan of orphans) {
    const full = expandHome(orphan)
    const name = flatten(full)
    await io().writeText(joinPath(backupDir, name), await readOrEmpty(full))
    entries.push({ path: full, backup: name, existed: true, removed: true })
  }

  const index: BackupIndex = { id, when: new Date().toISOString(), entries }
  await io().writeText(joinPath(backupDir, BACKUP_INDEX_FILE), `${JSON.stringify(index, null, 2)}\n`)

  const written: string[] = []
  for (const file of changed) {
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

export const listBackups = async (): Promise<BackupIndex[]> => {
  const [, entries] = await tryit(() => io().readDir(paths.backupsDir))()
  if (!entries) return []
  const dirs = entries.filter((entry) => entry.isDirectory).map((entry) => entry.name)

  const found: BackupIndex[] = []
  for (const dir of dirs) {
    try {
      const raw = await io().readText(joinPath(paths.backupsDir, dir, BACKUP_INDEX_FILE))
      found.push(JSON.parse(raw) as BackupIndex)
    } catch {}
  }
  return alphabetical(found, (entry) => entry.id, 'desc')
}

export const restoreBackup = async (id: string): Promise<{ restored: string[]; deleted: string[] }> => {
  const raw = await io().readText(joinPath(paths.backupsDir, id, BACKUP_INDEX_FILE))
  const index = JSON.parse(raw) as BackupIndex

  const restored: string[] = []
  const deleted: string[] = []

  for (const entry of index.entries) {
    if (!entry.existed) {
      try {
        await io().removeFile(entry.path)
        deleted.push(entry.path)
      } catch {}
      continue
    }
    const content = await io().readText(joinPath(paths.backupsDir, id, entry.backup))
    await io().writeText(entry.path, content)
    restored.push(entry.path)
  }

  return { restored, deleted }
}

const flatten = (path: string): string => {
  return contractHome(path).replace(/^~\//, '').replace(/\//g, '_')
}

const timestamp = (): string => {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  )
}

const planConfined = async (
  path: string,
  block: string,
  absorb: (content: string) => AbsorbResult
): Promise<FilePlan> => {
  const before = await readOrEmpty(path)
  const split = splitAroundRegion(before)

  if (!split.hadRegion) {
    const whole = absorb(before)
    const { content } = spliceManagedRegion(whole.content, block)
    return makePlan(path, before, ensureTrailingNewline(content), true, whole.absorbed)
  }

  const head = absorb(split.head)
  const tail = absorb(split.tail)
  const content = assembleAroundRegion(head.content, block, tail.content)
  return makePlan(path, before, content, true, [...head.absorbed, ...tail.absorbed])
}

const ensureTrailingNewline = (content: string): string => {
  return content.endsWith('\n') ? content : `${content}\n`
}

const planWholeFile = async (path: string, content: string): Promise<FilePlan> => {
  const before = await readOrEmpty(path)
  return makePlan(path, before, content, false, [])
}

const makePlan = (
  path: string,
  before: string,
  after: string,
  confined: boolean,
  absorbed: string[]
): FilePlan => {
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

const readOrEmpty = async (path: string): Promise<string> => {
  const [, content] = await tryit(() => io().readText(path))()
  return content ?? ''
}

const findOrphans = async (manifest: Manifest): Promise<string[]> => {
  const known = new Set(manifest.profiles.map((profile) => basename(identFile(profile.id))))
  const [, dirEntries] = await tryit(() => io().readDir(paths.identDir))()
  if (!dirEntries) return []
  return dirEntries
    .map((entry) => entry.name)
    .filter((entry) => /^ident-.*\.gitconfig$/.test(entry) && !known.has(entry))
    .map((entry) => contractHome(`${paths.identDir}/${entry}`))
}

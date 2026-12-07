// npm run selftest
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { enabledVaults, readAgentToml } from '../src/lib/agentToml'
import { planFiles } from '../src/lib/apply'
import { scanRepos } from '../src/lib/cli'
import { runChecks } from '../src/lib/diagnostics'
import { importFromSystem } from '../src/lib/import'
import { initIo } from '../src/lib/io'
import { nodeIo } from '../src/lib/ioNode'
import { validateManifest } from '../src/lib/manifest'
import { listAgentKeys, listDiskKeys, onePasswordState } from '../src/lib/onepassword'
import { contractHome, paths } from '../src/lib/paths'
import { findKey, resolveProfile } from '../src/shared/manifest'
import { formatMsg } from '../src/shared/message'
import type { Msg } from '../src/types/message'
import { getIntl } from '../src/i18n/intl'

const intl = getIntl()
const fmt = (msg: Msg): string => formatMsg(intl, msg)

const line = (label: string): void => console.log(`\n=== ${label} ===`)

const main = async (): Promise<void> => {
  await initIo(nodeIo)

  line('import from system')
  const { manifest, notes } = await importFromSystem()
  for (const profile of manifest.profiles) {
    console.log(
      `  ${profile.id.padEnd(10)} ${(profile.email || '(no email)').padEnd(52)} ` +
        `${profile.alias} -> ${profile.host || '(no host)'}  ` +
        `key=${findKey(manifest, profile.key)?.label ?? 'none'}  sign=${profile.signing}`
    )
    console.log(`  ${' '.repeat(10)} folders: ${profile.folders.join(', ')}`)
  }
  console.log(`  lockedHosts: ${manifest.lockedHosts.join(', ') || '(none)'}`)
  if (notes.length) {
    console.log('  notes:')
    for (const note of notes) console.log(`    - ${fmt(note)}`)
  }

  line('manifest validates')
  const validation = validateManifest(manifest)
  console.log(
    validation.ok ? '  ok' : `  INVALID:\n    ${validation.errors.map(fmt).join('\n    ')}`
  )

  line('which identity wins per folder')
  for (const folder of [
    '~/dev/grestV3',
    '~/dev/matchfy-dev/matchfy-next',
    '~/dev/matchfy/matchbot',
    '~/dev/lunalabs/acme',
    '~/dev/lunalabs/cleep/app'
  ]) {
    const winner = resolveProfile(manifest, folder)
    console.log(`  ${folder.padEnd(34)} ${winner ? winner.id : '(no rule -> git errors)'}`)
  }

  line('generate plan (nothing is written)')
  const plan = await planFiles(manifest)
  for (const file of plan.files) {
    const status = file.changed ? 'DIFFERS' : 'identical'
    console.log(
      `  ${status.padEnd(10)} ${contractHome(file.path).padEnd(48)} ${
        file.confined ? 'confined to markers' : 'whole file'
      }`
    )
  }
  if (plan.blockers.length) console.log(`  blockers:\n    ${plan.blockers.map(fmt).join('\n    ')}`)
  if (plan.orphans.length) console.log(`  orphan ident files: ${plan.orphans.join(', ')}`)
  for (const file of plan.files) {
    if (file.absorbed.length === 0) continue
    console.log(`  absorbed into ${contractHome(file.path)}: ${file.absorbed.join(', ')}`)
  }

  line('marker containment: what the generated ssh config would keep')
  const sshPlan = plan.files.find((file) => file.path === paths.sshConfig)
  if (!sshPlan) {
    console.log('  MISSING ssh config plan')
  } else {
    const mustSurvive = [
      ['OrbStack include', 'Include ~/.orbstack/ssh/config'],
      ['catch-all Host *', 'Host *'],
      ['1Password agent line', 'IdentityAgent "~/Library/Group Containers']
    ] as const
    for (const [label, needle] of mustSurvive) {
      const present = sshPlan.after.includes(needle)
      console.log(`  ${present ? 'kept   ' : 'LOST   '} ${label}`)
    }
    const orbstackFirst =
      sshPlan.after.indexOf('Include ~/.orbstack/ssh/config') <
      firstHostIndex(sshPlan.after)
    console.log(`  ${orbstackFirst ? 'ok     ' : 'BROKEN '} OrbStack include still above every Host`)
  }

  line('diff preview (ssh config)')
  console.log(sshPlan?.diff ? indent(sshPlan.diff) : '  (no change)')

  const previewFlag = process.argv.indexOf('--preview')
  if (previewFlag !== -1) {
    const dir = process.argv[previewFlag + 1]
    if (!dir) throw new Error('--preview needs a directory')
    line(`preview written to ${dir}`)
    await mkdir(dir, { recursive: true })
    for (const file of plan.files) {
      const name = contractHome(file.path).replace(/^~\//, '').replace(/\//g, '_')
      await writeFile(join(dir, name), file.after, 'utf8')
      console.log(`  ${name}`)
    }
  }

  line('keys')
  const agent = await listAgentKeys()
  for (const key of agent) console.log(`  agent  ${key.fingerprint}  ${key.comment}`)
  for (const key of await listDiskKeys()) {
    console.log(`  disk   ${key.isPrivate ? 'PRIVATE' : 'public '}  ${key.path}`)
  }

  line('1Password CLI')
  const op = await onePasswordState()
  console.log(
    op.available
      ? `  available, connected as ${op.account}`
      : `  unavailable (${op.reason}): ${fmt(op.hint)}`
  )
  console.log(`  vaults served by the agent: ${enabledVaults(await readAgentToml()).join(', ')}`)

  line('repo scan (via git-identity --json)')
  try {
    const scan = await scanRepos()
    console.log(
      `  ${scan.rows.length} to align, ${scan.alignedCount} fine, ` +
        `${scan.skippedCount} skipped, ${scan.stranded.length} stranded, ` +
        `${scan.withoutRule.length} without a rule`
    )
    for (const stranded of scan.stranded) {
      console.log(`  stranded  ${contractHome(stranded.repo)}  ${stranded.url}`)
    }
  } catch (error) {
    console.log(`  FAILED: ${(error as Error).message}`)
  }

  line('doctor')
  for (const check of await runChecks(manifest)) {
    const mark = { ok: 'ok  ', warn: 'warn', fail: 'FAIL', skip: 'skip' }[check.status]
    console.log(`  ${mark}  ${fmt(check.title)}`)
    console.log(`        ${fmt(check.detail)}`)
    if (check.fix) console.log(`        fix: ${fmt(check.fix)}`)
  }

  line('sanity: the real files are untouched')
  const sshNow = await readFile(paths.sshConfig, 'utf8')
  console.log(`  ${sshNow === sshPlan?.before ? 'ok' : 'CHANGED ON DISK'}`)
}

const firstHostIndex = (content: string): number => {
  const match = /^\s*Host\s+/im.exec(content)
  return match?.index ?? Number.MAX_SAFE_INTEGER
}

const indent = (text: string): string => {
  return text
    .split('\n')
    .map((row) => `  ${row}`)
    .join('\n')
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})

/**
 * Exercises the write path end to end against a *copy* of the real config,
 * inside a throwaway home directory. Nothing real is touched.
 *
 *   npx tsx scripts/apply-test.ts
 *
 * What it proves, in order: the apply writes, the result is idempotent (a
 * second plan finds nothing to do), the user's own content survives, the
 * generated config behaves identically under `ssh -G`, and a restore puts
 * every byte back.
 */
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const realHome = process.env['HOME'] ?? ''
const sandbox = await mkdtemp(join(tmpdir(), 'git-identity-test-'))

// The adapter resolves $HOME when initIo runs, so it has to be redirected
// before anything from src/lib is imported.
process.env['HOME'] = sandbox

const { planFiles, applyPlan, listBackups, restoreBackup } = await import('../src/lib/apply')
const { importFromSystem } = await import('../src/lib/import')
const { initIo } = await import('../src/lib/io')
const { nodeIo } = await import('../src/lib/ioNode')

let failures = 0

const check = (label: string, condition: boolean, detail = ''): void => {
  if (!condition) failures += 1
  console.log(`  ${condition ? 'ok  ' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

const seed = async (): Promise<void> => {
  await mkdir(join(sandbox, '.ssh'), { recursive: true })
  await mkdir(join(sandbox, '.config/git'), { recursive: true })

  await cp(join(realHome, '.gitconfig'), join(sandbox, '.gitconfig'))
  await cp(join(realHome, '.ssh/config'), join(sandbox, '.ssh/config'))
  await cp(join(realHome, '.ssh/allowed_signers'), join(sandbox, '.ssh/allowed_signers'))

  for (const entry of await readdir(join(realHome, '.ssh'))) {
    if (entry.endsWith('.pub')) {
      await cp(join(realHome, '.ssh', entry), join(sandbox, '.ssh', entry))
    }
  }
  for (const entry of await readdir(join(realHome, '.config/git'))) {
    if (entry.startsWith('ident-')) {
      await cp(join(realHome, '.config/git', entry), join(sandbox, '.config/git', entry))
    }
  }
}

const sshResolve = (configPath: string, host: string): string => {
  try {
    return execFileSync('ssh', ['-F', configPath, '-G', host], { encoding: 'utf8' })
      .split('\n')
      .filter((line) => /^(hostname|identityfile|identitiesonly|identityagent) /.test(line))
      .sort()
      .join('\n')
  } catch {
    return 'ERROR'
  }
}

const main = async (): Promise<void> => {
  console.log(`sandbox home: ${sandbox}\n`)
  await seed()
  await initIo(nodeIo)

  const before = {
    gitconfig: await readFile(join(sandbox, '.gitconfig'), 'utf8'),
    sshConfig: await readFile(join(sandbox, '.ssh/config'), 'utf8')
  }

  console.log('import + plan')
  const { manifest } = await importFromSystem()
  const plan = await planFiles(manifest)
  check('manifest has rules', manifest.profiles.length > 0, `${manifest.profiles.length}`)
  check('plan has no blockers', plan.blockers.length === 0, plan.blockers.join('; '))
  check('plan has changes', plan.files.some((file) => file.changed))

  console.log('\napply')
  const outcome = await applyPlan(plan)
  check('files written', outcome.written.length > 0, `${outcome.written.length}`)
  check('backup folder created', outcome.backupDir.includes(outcome.backupId))

  console.log('\nthe user’s own content survived')
  const sshAfter = await readFile(join(sandbox, '.ssh/config'), 'utf8')
  check('OrbStack include kept', sshAfter.includes('Include ~/.orbstack/ssh/config'))
  check(
    'OrbStack include still above every Host',
    sshAfter.indexOf('Include ~/.orbstack/ssh/config') <
      (/^\s*Host\s+/im.exec(sshAfter)?.index ?? Number.MAX_SAFE_INTEGER)
  )
  check('catch-all Host * kept', /^Host \*/m.test(sshAfter))
  check(
    'hand-written comment kept',
    sshAfter.includes('g.aremare had an alias here') ||
      !before.sshConfig.includes('g.aremare had an alias here')
  )
  const hostLines = sshAfter.split('\n').filter((line) => /^Host /.test(line))
  check(
    'no duplicate Host blocks',
    new Set(hostLines).size === hostLines.length,
    hostLines.join(' | ')
  )

  const gitAfter = await readFile(join(sandbox, '.gitconfig'), 'utf8')
  check('useConfigOnly kept', gitAfter.includes('useConfigOnly = true'))
  check('defaultBranch kept', gitAfter.includes('defaultBranch'))

  console.log('\nssh resolves the same as the original config')
  for (const host of ['github-personal', 'gitlab-cleep', 'gitlab-matchfy', 'github.com']) {
    check(
      `ssh -G ${host}`,
      sshResolve(join(sandbox, '.ssh/config'), host) ===
        sshResolve(join(realHome, '.ssh/config'), host)
    )
  }

  console.log('\nidempotent')
  const second = await planFiles(manifest)
  const stillChanged = second.files.filter((file) => file.changed)
  check(
    'second plan is a no-op',
    stillChanged.length === 0,
    stillChanged.map((file) => file.path).join(', ')
  )
  for (const file of stillChanged) {
    console.log(file.diff.replace(/^/gm, '    '))
  }

  console.log('\nagent.toml surgery (pure functions, on the real file’s content)')
  const { enabledVaults, addVault, removeVault } = await import('../src/lib/agentToml')
  const toml = await readFile(join(realHome, '.config/1Password/ssh/agent.toml'), 'utf8')
  const header = '# This is the 1Password SSH agent config file'

  const original = enabledVaults(toml)
  check('reads the enabled vaults', original.length > 0, original.join(', '))

  const withTest = addVault(toml, 'zz-test-vault')
  check('add enables the vault', enabledVaults(withTest).includes('zz-test-vault'))
  check('add keeps every original vault', original.every((v) => enabledVaults(withTest).includes(v)))
  check('add keeps 1Password’s header', withTest.includes(header))
  check('add is idempotent', addVault(withTest, 'zz-test-vault') === withTest)

  const undone = removeVault(withTest, 'zz-test-vault')
  check('remove undoes the add', !enabledVaults(undone).includes('zz-test-vault'))
  check('remove keeps every original vault', original.every((v) => enabledVaults(undone).includes(v)))
  check('remove keeps 1Password’s header', undone.includes(header))

  const withoutFirst = removeVault(toml, original[0] ?? '')
  check(
    'removing one vault leaves the others',
    enabledVaults(withoutFirst).length === original.length - 1,
    enabledVaults(withoutFirst).join(', ')
  )

  console.log('\nrestore')
  const backups = await listBackups()
  check('backup is listed', backups.length === 1, `${backups.length}`)
  await restoreBackup(outcome.backupId)
  check(
    '.gitconfig byte-identical to the original',
    (await readFile(join(sandbox, '.gitconfig'), 'utf8')) === before.gitconfig
  )
  check(
    '.ssh/config byte-identical to the original',
    (await readFile(join(sandbox, '.ssh/config'), 'utf8')) === before.sshConfig
  )

  console.log(`\n${failures === 0 ? 'all checks passed' : `${failures} FAILED`}`)
}

try {
  await main()
} finally {
  process.env['HOME'] = realHome
  await rm(sandbox, { recursive: true, force: true })
}

process.exit(failures === 0 ? 0 : 1)

import { CLI_SCAN_TIMEOUT_MS } from '@config/timeouts'
import { LocalizedError } from '@shared/message'
import type { RepoScan } from '@models/repo'
import { io } from './io'
import { contractHome, paths } from './paths'

const cliFailed = (code: number | null, stderr: string): LocalizedError => {
  const suffix = stderr ? `\n${stderr.trim()}` : ''
  const path = contractHome(paths.identityCli)
  return new LocalizedError(
    { id: 'error.cli.failed', values: { code: String(code), path, stderr: suffix } },
    `git-identity failed (exit ${String(code)}). Is it installed at ${path}?${suffix}`
  )
}

export const scanRepos = async (): Promise<RepoScan> => {
  const result = await io().run(paths.identityCli, ['--json'], { timeoutMs: CLI_SCAN_TIMEOUT_MS })

  if (result.timedOut) {
    throw new LocalizedError(
      { id: 'error.cli.scanTimeout' },
      'git-identity took too long to scan the home directory'
    )
  }
  if (result.code !== 0) throw cliFailed(result.code, result.stderr)

  try {
    return JSON.parse(result.stdout) as RepoScan
  } catch {
    throw new LocalizedError(
      { id: 'error.cli.notJson' },
      'git-identity --json returned something that is not JSON'
    )
  }
}

export const alignRepos = async (options: { locals: boolean }): Promise<string> => {
  const args = options.locals ? ['--apply', '--locals'] : ['--apply']
  const result = await io().run(paths.identityCli, args, { timeoutMs: CLI_SCAN_TIMEOUT_MS })

  if (result.timedOut) {
    throw new LocalizedError({ id: 'error.cli.applyTimeout' }, 'git-identity took too long to apply')
  }
  if (result.code !== 0) throw cliFailed(result.code, result.stderr)

  return result.stdout
}

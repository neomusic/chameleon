import type { RepoScan } from '@shared/types'
import { io } from './io'
import { contractHome, paths } from './paths'

/**
 * Wraps `git-identity --json`.
 *
 * The repo scanner is not reimplemented here on purpose: the CLI already walks
 * the repos, maps hosts to aliases, detects stranded remotes and handles the
 * skip list and the backups, and it keeps working on its own without the GUI.
 * One implementation of those rules, two front ends.
 */
export async function scanRepos(): Promise<RepoScan> {
  const result = await io().run(paths.identityCli, ['--json'], { timeoutMs: 120_000 })

  if (result.timedOut) {
    throw new Error('git-identity took too long to scan the home directory')
  }
  if (result.code !== 0) {
    throw new Error(
      `git-identity failed (exit ${String(result.code)}). ` +
        `Is it installed at ${contractHome(paths.identityCli)}?` +
        (result.stderr ? `\n${result.stderr.trim()}` : '')
    )
  }

  try {
    return JSON.parse(result.stdout) as RepoScan
  } catch {
    throw new Error('git-identity --json returned something that is not JSON')
  }
}

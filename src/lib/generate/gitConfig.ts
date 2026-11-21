import { defaultProfile, type Manifest } from '@shared/manifest'
import { contractHome, identFile } from '../paths'

/**
 * The includeIf block, plus the fallback policy.
 *
 * Two things carry the behaviour and are easy to get wrong by hand: the
 * trailing slash, which makes a rule recursive, and the order, which *is* the
 * precedence — git applies every matching include in file order and the last
 * one wins.
 *
 * `useConfigOnly` is always on. With a rule on `~` it never fires inside the
 * home directory; without one it is what turns "no rule here" into a refusal
 * instead of a commit signed by whoever happened to be configured.
 */
export function renderGitConfig(manifest: Manifest): string {
  const fallback = defaultProfile(manifest)
  const lines = [
    fallback
      ? `# Anything without a more specific rule belongs to "${fallback.id}".`
      : '# No rule on ~: git refuses to commit where nothing matches.',
    '[user]',
    '\tuseConfigOnly = true',
    '',
    '# Recursive per folder. Last matching rule wins, so specific ones go last.'
  ]

  for (const profile of manifest.profiles) {
    for (const folder of profile.folders) {
      lines.push('')
      lines.push(`[includeIf "gitdir/i:${withTrailingSlash(contractHome(folder))}"]`)
      lines.push(`\tpath = ${contractHome(identFile(profile.id))}`)
    }
  }

  return lines.join('\n')
}

function withTrailingSlash(folder: string): string {
  return folder.endsWith('/') ? folder : `${folder}/`
}

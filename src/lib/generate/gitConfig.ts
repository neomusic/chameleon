import { defaultProfile } from '@shared/manifest'
import type { Manifest } from '@models/manifest'
import { contractHome, identFile } from '../paths'

// Trailing slash makes a rule recursive; order is the precedence (git applies
// every matching include in file order, last one wins).
export const renderGitConfig = (manifest: Manifest): string => {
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

const withTrailingSlash = (folder: string): string => {
  return folder.endsWith('/') ? folder : `${folder}/`
}

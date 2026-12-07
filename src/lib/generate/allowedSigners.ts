import { findKey } from '@shared/manifest'
import type { Manifest } from '@models/manifest'
import { readPublicKey } from '../publicKey'

// namespaces="git" keeps a trusted key from being replayed outside git.
export const renderAllowedSigners = async (manifest: Manifest): Promise<string> => {
  const lines = [
    '# Generated from ~/.config/chameleon/identities.json.',
    '# Keys accepted when verifying commit signatures.'
  ]

  for (const profile of manifest.profiles) {
    lines.push('', `# ${profile.id}`)

    if (!profile.signing) {
      lines.push('# signing disabled')
      continue
    }
    if (!profile.email) {
      lines.push('# no commit email to attribute a signature to')
      continue
    }

    const material = await readPublicKey(findKey(manifest, profile.key)?.publicKeyFile)
    if (!material) {
      lines.push('# public key not readable')
      continue
    }
    lines.push(`${profile.email} namespaces="git" ${material.type} ${material.blob}`)
  }

  return `${lines.join('\n')}\n`
}

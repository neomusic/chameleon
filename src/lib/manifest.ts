import { tryit } from 'radash'
import { getIntl } from '@i18n/intl'
import { DEFAULT_MANIFEST } from '@config/manifest'
import { formatMsg, LocalizedError } from '@shared/message'
import type { Msg } from '@models/message'
import { msgFromIssue } from '@shared/manifest'
import { manifestSchema, type LoadedManifest, type Manifest } from '@models/manifest'
import { io } from './io'
import { paths } from './paths'

export const loadManifest = async (): Promise<LoadedManifest> => {
  const [, raw] = await tryit(() => io().readText(paths.manifest))()
  if (raw === undefined) return { manifest: DEFAULT_MANIFEST, path: paths.manifest, existed: false }

  const parsed = manifestSchema.safeParse(JSON.parse(raw) as unknown)
  if (!parsed.success) {
    const intl = getIntl()
    const issues = parsed.error.issues.map((issue) => formatMsg(intl, msgFromIssue(issue))).join('; ')
    throw new LocalizedError(
      { id: 'manifest.invalid', values: { path: paths.manifest, issues } },
      `${paths.manifest} is not a valid manifest:\n${parsed.error.issues
        .map((issue) => `  ${issue.path.join('.') || 'manifest'}: ${issue.message}`)
        .join('\n')}`
    )
  }

  return { manifest: parsed.data, path: paths.manifest, existed: true }
}

export const saveManifest = async (manifest: Manifest): Promise<void> => {
  const parsed = manifestSchema.parse(manifest)
  await io().writeText(paths.manifest, `${JSON.stringify(parsed, null, 2)}\n`, 0o600)
}

export const validateManifest = (manifest: unknown): { ok: boolean; errors: Msg[] } => {
  const parsed = manifestSchema.safeParse(manifest)
  return parsed.success
    ? { ok: true, errors: [] }
    : { ok: false, errors: parsed.error.issues.map(msgFromIssue) }
}

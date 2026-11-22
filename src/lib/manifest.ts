import { manifestSchema, type Manifest } from '@shared/manifest'
import { io } from './io'
import { paths } from './paths'

export interface LoadedManifest {
  manifest: Manifest
  path: string
  /** false when the file does not exist yet and the caller should import. */
  existed: boolean
}

const EMPTY: Manifest = { version: 1, keys: [], profiles: [], lockedHosts: [] }

export async function loadManifest(): Promise<LoadedManifest> {
  let raw: string
  try {
    raw = await io().readText(paths.manifest)
  } catch {
    return { manifest: EMPTY, path: paths.manifest, existed: false }
  }

  const parsed = manifestSchema.safeParse(JSON.parse(raw) as unknown)
  if (!parsed.success) {
    throw new Error(
      `${paths.manifest} is not a valid manifest:\n${parsed.error.issues
        .map((issue) => `  ${issue.path.join('.') || 'manifest'}: ${issue.message}`)
        .join('\n')}`
    )
  }

  return { manifest: parsed.data, path: paths.manifest, existed: true }
}

export async function saveManifest(manifest: Manifest): Promise<void> {
  const parsed = manifestSchema.parse(manifest)
  // The Rust side creates missing parent directories, so there is no mkdir
  // step here. 0600 because the manifest names accounts and key files.
  await io().writeText(paths.manifest, `${JSON.stringify(parsed, null, 2)}\n`, 0o600)
}

export function validateManifest(manifest: unknown): { ok: boolean; errors: string[] } {
  const parsed = manifestSchema.safeParse(manifest)
  return parsed.success
    ? { ok: true, errors: [] }
    : {
        ok: false,
        errors: parsed.error.issues.map(
          (issue) => `${issue.path.join('.') || 'manifest'}: ${issue.message}`
        )
      }
}

import { z } from 'zod'

/**
 * Source of truth for the whole setup. Everything written into ~/.ssh/config,
 * ~/.gitconfig, ~/.config/git/ident-*.gitconfig and ~/.ssh/allowed_signers is
 * derived from it.
 *
 * Types are inferred from these schemas, so the logic and the UI cannot drift
 * apart.
 */

/** A key the user chose to manage here. The rest of the agent stays hidden. */
const importedKeySchema = z.object({
  /** 1Password item title, or a label for a key on disk. */
  label: z.string().min(1),
  source: z.enum(['1password', 'file']),
  vault: z.string().optional(),
  /** Public key on disk: what IdentityFile points at. */
  publicKeyFile: z.string().min(1),
  /** Only for keys on disk. */
  privateKeyFile: z.string().optional(),
  fingerprint: z.string().optional()
})

const profileSchema = z.object({
  /** Stable slug; names the generated ident-<id>.gitconfig. */
  id: z
    .string()
    .min(1)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'lowercase letters, digits and dashes only'),
  name: z.string().min(1),
  email: z.string(),
  /** Folders this profile owns, recursively. Array order is precedence. */
  folders: z.array(z.string().min(1)).min(1),
  /** Canonical host. May be empty when a self-hosted server is not set up yet. */
  host: z.string(),
  alias: z
    .string()
    .min(1)
    .regex(/^[A-Za-z0-9._-]+$/, 'must be usable as an ssh Host alias'),
  /** Label of the imported key, or null for "no key". */
  key: z.string().nullable(),
  signing: z.boolean().default(false),
  rewriteRemotes: z.boolean().default(true),
  note: z.string().optional()
})

export const manifestSchema = z
  .object({
    version: z.literal(1),
    keys: z.array(importedKeySchema).default([]),
    profiles: z.array(profileSchema),
    /** Hosts that get `IdentityFile none`, so a canonical URL cannot sneak through. */
    lockedHosts: z.array(z.string().min(1)).default([])
  })
  .superRefine((manifest, ctx) => {
    const seen = new Map<string, number>()
    manifest.profiles.forEach((profile, index) => {
      for (const field of ['id', 'alias'] as const) {
        const key = `${field}:${profile[field]}`
        const first = seen.get(key)
        if (first === undefined) seen.set(key, index)
        else
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['profiles', index, field],
            message: `duplicate ${field} "${profile[field]}", already used by rule #${first + 1}`
          })
      }

      if (profile.key !== null && !manifest.keys.some((key) => key.label === profile.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profiles', index, 'key'],
          message: `key "${profile.key}" is not among the imported keys`
        })
      }
    })
  })

export type ImportedKey = z.infer<typeof importedKeySchema>
export type Profile = z.infer<typeof profileSchema>
export type Manifest = z.infer<typeof manifestSchema>

export const HOME_FOLDER = '~'

/**
 * Every rule, flattened to one row per folder and ordered the way git resolves
 * them. This is the view the UI works in: people think in folders, not in
 * profiles that happen to own folders.
 */
export interface FolderRule {
  folder: string
  profile: Profile
  /** Index of the profile in the manifest, for editing. */
  profileIndex: number
}

export function folderRules(manifest: Manifest): FolderRule[] {
  return manifest.profiles.flatMap((profile, profileIndex) =>
    profile.folders.map((folder) => ({ folder, profile, profileIndex }))
  )
}

/** The profile that owns `~`, i.e. what applies where no other rule matches. */
export function defaultProfile(manifest: Manifest): Profile | undefined {
  return manifest.profiles.find((profile) =>
    profile.folders.some((folder) => normalizeFolder(folder) === normalizeFolder(HOME_FOLDER))
  )
}

/** Mirrors git: every matching rule applies in order, the last one wins. */
function resolveChain(manifest: Manifest, folder: string): Profile[] {
  const target = normalizeFolder(folder)
  return manifest.profiles.filter((profile) =>
    profile.folders.some((candidate) => {
      const prefix = normalizeFolder(candidate)
      return target === prefix || target.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`)
    })
  )
}

export function resolveProfile(manifest: Manifest, folder: string): Profile | undefined {
  return resolveChain(manifest, folder).at(-1)
}

export function findKey(manifest: Manifest, label: string | null): ImportedKey | undefined {
  return label === null ? undefined : manifest.keys.find((key) => key.label === label)
}

export function normalizeFolder(folder: string): string {
  return folder.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/'
}

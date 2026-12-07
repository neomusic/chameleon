import { z } from 'zod'

export const KeySource = { OnePassword: '1password', File: 'file' } as const
export const keySourceSchema = z.nativeEnum(KeySource)
export type KeySource = z.infer<typeof keySourceSchema>

export const importedKeySchema = z.object({
  label: z.string().min(1),
  source: keySourceSchema,
  vault: z.string().optional(),
  publicKeyFile: z.string().min(1),
  privateKeyFile: z.string().optional(),
  fingerprint: z.string().optional()
})
export type ImportedKey = z.infer<typeof importedKeySchema>

export const profileSchema = z.object({
  id: z
    .string()
    .min(1)
    .refine((value) => /^[a-z0-9][a-z0-9-]*$/.test(value), {
      message: 'lowercase letters, digits and dashes only',
      params: { id: 'validate.ruleId.pattern' }
    }),
  name: z.string().min(1),
  email: z.string(),
  folders: z.array(z.string().min(1)).min(1),
  host: z.string(),
  alias: z
    .string()
    .min(1)
    .refine((value) => /^[A-Za-z0-9._-]+$/.test(value), {
      message: 'must be usable as an ssh Host alias',
      params: { id: 'validate.alias.pattern' }
    }),
  key: z.string().nullable(),
  signing: z.boolean().default(false),
  rewriteRemotes: z.boolean().default(true),
  note: z.string().optional()
})
export type Profile = z.infer<typeof profileSchema>

export const manifestSchema = z
  .object({
    version: z.literal(1),
    keys: z.array(importedKeySchema).default([]),
    profiles: z.array(profileSchema),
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
            message: `duplicate ${field} "${profile[field]}", already used by rule #${first + 1}`,
            params: {
              id: 'validate.duplicateField',
              values: { field, value: profile[field], first: first + 1 }
            }
          })
      }

      if (profile.key !== null && !manifest.keys.some((key) => key.label === profile.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['profiles', index, 'key'],
          message: `key "${profile.key}" is not among the imported keys`,
          params: { id: 'validate.keyNotImported', values: { key: profile.key } }
        })
      }
    })
  })
export type Manifest = z.infer<typeof manifestSchema>

export const loadedManifestSchema = z.object({
  manifest: manifestSchema,
  path: z.string(),
  existed: z.boolean()
})
export type LoadedManifest = z.infer<typeof loadedManifestSchema>

// Derived in-memory from an already-validated Manifest - no zod schema.
export interface FolderRule {
  folder: string
  profile: Profile
  profileIndex: number
}

import { z } from 'zod'
import type { MessageId } from '@i18n/ids'
import type { Msg } from './message'

const importedKeySchema = z.object({
  label: z.string().min(1),
  source: z.enum(['1password', 'file']),
  vault: z.string().optional(),
  publicKeyFile: z.string().min(1),
  privateKeyFile: z.string().optional(),
  fingerprint: z.string().optional()
})

const profileSchema = z.object({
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

export type ImportedKey = z.infer<typeof importedKeySchema>
export type Profile = z.infer<typeof profileSchema>
export type Manifest = z.infer<typeof manifestSchema>

interface CustomIssueParams {
  id: MessageId
  values?: Record<string, string | number | Msg>
}

const hasMsgId = (params: unknown): params is CustomIssueParams => {
  return (
    typeof params === 'object' &&
    params !== null &&
    typeof (params as { id?: unknown }).id === 'string'
  )
}

export const msgFromIssue = (issue: z.ZodIssue): Msg => {
  if (issue.code === 'custom' && hasMsgId(issue.params)) {
    return issue.params.values ? { id: issue.params.id, values: issue.params.values } : { id: issue.params.id }
  }
  return {
    id: 'validate.schema',
    values: { path: issue.path.join('.') || 'manifest', message: issue.message }
  }
}

export const HOME_FOLDER = '~'

export interface FolderRule {
  folder: string
  profile: Profile
  profileIndex: number
}

export const folderRules = (manifest: Manifest): FolderRule[] => {
  return manifest.profiles.flatMap((profile, profileIndex) =>
    profile.folders.map((folder) => ({ folder, profile, profileIndex }))
  )
}

export const defaultProfile = (manifest: Manifest): Profile | undefined => {
  return manifest.profiles.find((profile) =>
    profile.folders.some((folder) => normalizeFolder(folder) === normalizeFolder(HOME_FOLDER))
  )
}

const resolveChain = (manifest: Manifest, folder: string): Profile[] => {
  const target = normalizeFolder(folder)
  return manifest.profiles.filter((profile) =>
    profile.folders.some((candidate) => {
      const prefix = normalizeFolder(candidate)
      return target === prefix || target.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`)
    })
  )
}

export const resolveProfile = (manifest: Manifest, folder: string): Profile | undefined => {
  return resolveChain(manifest, folder).at(-1)
}

export const findKey = (manifest: Manifest, label: string | null): ImportedKey | undefined => {
  return label === null ? undefined : manifest.keys.find((key) => key.label === label)
}

export const normalizeFolder = (folder: string): string => {
  return folder.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/'
}

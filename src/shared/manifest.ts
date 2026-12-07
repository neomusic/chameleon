import { z } from 'zod'
import type { MessageId } from '@i18n/ids'
import type { ImportedKey, Manifest, Profile } from '@models/manifest'
import { HOME_FOLDER } from '@config/paths'
import type { Msg } from '@models/message'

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

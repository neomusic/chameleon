import { ABSOLUTE_PATHS, RELATIVE_PATHS } from '@config/paths'
import { LocalizedError } from '@shared/message'
import { homeDir } from './io'
import { joinPath, normalizePath } from './pathutil'

// Getters, not constants: the home directory is only known after initIo().
export const paths = {
  get manifest(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.manifest)
  },
  get backupsDir(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.backupsDir)
  },
  get gitconfig(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.gitconfig)
  },
  get sshConfig(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.sshConfig)
  },
  get sshDir(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.sshDir)
  },
  get allowedSigners(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.allowedSigners)
  },
  get identDir(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.identDir)
  },
  get agentToml(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.agentToml)
  },
  get onePasswordAgentSock(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.onePasswordAgentSock)
  },
  get onePasswordSigner(): string {
    return ABSOLUTE_PATHS.onePasswordSigner
  },
  get towerGit(): string {
    return ABSOLUTE_PATHS.towerGit
  },
  get towerProfiles(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.towerProfiles)
  },
  get identityCli(): string {
    return joinPath(homeDir(), RELATIVE_PATHS.identityCli)
  }
}

export const identFile = (identityId: string): string => {
  return joinPath(paths.identDir, `ident-${identityId}.gitconfig`)
}

export const expandHome = (input: string): string => {
  if (input === '~') return homeDir()
  if (input.startsWith('~/')) return joinPath(homeDir(), input.slice(2))
  return input
}

export const contractHome = (input: string): string => {
  const home = homeDir()
  const absolute = normalizePath(expandHome(input))
  if (absolute === home) return '~'
  return absolute.startsWith(`${home}/`) ? `~${absolute.slice(home.length)}` : absolute
}

export const assertInsideHome = (input: string, what: string): string => {
  const home = homeDir()
  const absolute = normalizePath(expandHome(input))
  if (!absolute.startsWith('/')) {
    throw new LocalizedError(
      { id: 'error.paths.notAbsolute', values: { what, input } },
      `${what} is not an absolute path: ${input}`
    )
  }
  if (absolute !== home && !absolute.startsWith(`${home}/`)) {
    throw new LocalizedError(
      { id: 'error.paths.outsideHome', values: { what, input } },
      `${what} is outside the home directory: ${input}`
    )
  }
  return absolute
}

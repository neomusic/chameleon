import { LocalizedError } from '@shared/message'
import { homeDir } from './io'
import { joinPath, normalizePath } from './pathutil'

export const MARKER_BEGIN = '# >>> chameleon:begin - generated, do not edit by hand >>>'
export const MARKER_END = '# <<< chameleon:end <<<'

// Getters, not constants: the home directory is only known after initIo().
export const paths = {
  get manifest(): string {
    return joinPath(homeDir(), '.config/chameleon/identities.json')
  },
  get backupsDir(): string {
    return joinPath(homeDir(), '.config/chameleon/backups')
  },
  get gitconfig(): string {
    return joinPath(homeDir(), '.gitconfig')
  },
  get sshConfig(): string {
    return joinPath(homeDir(), '.ssh/config')
  },
  get sshDir(): string {
    return joinPath(homeDir(), '.ssh')
  },
  get allowedSigners(): string {
    return joinPath(homeDir(), '.ssh/allowed_signers')
  },
  get identDir(): string {
    return joinPath(homeDir(), '.config/git')
  },
  get agentToml(): string {
    return joinPath(homeDir(), '.config/1Password/ssh/agent.toml')
  },
  get onePasswordAgentSock(): string {
    return joinPath(homeDir(), 'Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock')
  },
  get onePasswordSigner(): string {
    return '/Applications/1Password.app/Contents/MacOS/op-ssh-sign'
  },
  get towerGit(): string {
    return '/Applications/Tower.app/Contents/Resources/git/bin/git'
  },
  get towerProfiles(): string {
    return joinPath(
      homeDir(),
      'Library/Application Support/com.fournova.Tower3/git-user-profiles.plist'
    )
  },
  get identityCli(): string {
    return joinPath(homeDir(), '.local/bin/git-identity')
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

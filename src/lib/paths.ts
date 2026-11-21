import { homeDir } from './io'
import { joinPath, normalizePath } from './pathutil'

/**
 * Markers delimiting the region this app owns inside a file it does not own
 * entirely. Everything outside them is the user's and is never touched:
 * ~/.ssh/config holds the OrbStack include (which must stay above every Host
 * block), the `Host *` agent line and the server hosts; ~/.gitconfig holds
 * init.defaultBranch, pull.rebase and user.useConfigOnly.
 */
export const MARKER_BEGIN = '# >>> chameleon:begin - generated, do not edit by hand >>>'
export const MARKER_END = '# <<< chameleon:end <<<'

/**
 * Getters rather than constants: the home directory is only known after
 * initIo() has resolved it, and these are read all over the place.
 */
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
  /** Tower ships its own git; querying it is how we know what the GUI sees. */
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

export function identFile(identityId: string): string {
  return joinPath(paths.identDir, `ident-${identityId}.gitconfig`)
}

/** `~/x` -> `/Users/me/x`. Leaves absolute paths alone. */
export function expandHome(input: string): string {
  if (input === '~') return homeDir()
  if (input.startsWith('~/')) return joinPath(homeDir(), input.slice(2))
  return input
}

/** `/Users/me/x` -> `~/x`, for display and for writing into config files. */
export function contractHome(input: string): string {
  const home = homeDir()
  const absolute = normalizePath(expandHome(input))
  if (absolute === home) return '~'
  return absolute.startsWith(`${home}/`) ? `~${absolute.slice(home.length)}` : absolute
}

/**
 * A manifest is a JSON file that could have been hand-edited, so a path
 * escaping the home directory must not be accepted. Rust enforces the same
 * boundary; this is here to fail early with a readable message.
 */
export function assertInsideHome(input: string, what: string): string {
  const home = homeDir()
  const absolute = normalizePath(expandHome(input))
  if (!absolute.startsWith('/')) {
    throw new Error(`${what} is not an absolute path: ${input}`)
  }
  if (absolute !== home && !absolute.startsWith(`${home}/`)) {
    throw new Error(`${what} is outside the home directory: ${input}`)
  }
  return absolute
}

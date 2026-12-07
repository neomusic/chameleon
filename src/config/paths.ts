export const MARKER_BEGIN = '# >>> chameleon:begin - generated, do not edit by hand >>>'
export const MARKER_END = '# <<< chameleon:end <<<'

export const HOME_FOLDER = '~'

// Relative to the home directory, resolved at runtime once homeDir() is known.
export const RELATIVE_PATHS = {
  manifest: '.config/chameleon/identities.json',
  backupsDir: '.config/chameleon/backups',
  gitconfig: '.gitconfig',
  sshConfig: '.ssh/config',
  sshDir: '.ssh',
  allowedSigners: '.ssh/allowed_signers',
  identDir: '.config/git',
  agentToml: '.config/1Password/ssh/agent.toml',
  onePasswordAgentSock: 'Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock',
  towerProfiles: 'Library/Application Support/com.fournova.Tower3/git-user-profiles.plist',
  identityCli: '.local/bin/git-identity'
} as const

export const ABSOLUTE_PATHS = {
  onePasswordSigner: '/Applications/1Password.app/Contents/MacOS/op-ssh-sign',
  towerGit: '/Applications/Tower.app/Contents/Resources/git/bin/git'
} as const

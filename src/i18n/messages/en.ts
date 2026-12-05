const en = {
  'error.raw': '{message}',

  'validate.ruleId.pattern': 'lowercase letters, digits and dashes only',
  'validate.alias.pattern': 'must be usable as an ssh Host alias',
  'validate.duplicateField': 'duplicate {field} "{value}", already used by rule #{first}',
  'validate.keyNotImported': 'key "{key}" is not among the imported keys',
  'validate.schema': '{path}: {message}',

  'manifest.invalid': '{path} is not a valid manifest: {issues}',

  'check.timeout.detail': 'the server did not answer in time',
  'check.permissionDenied.detail': 'Permission denied (publickey)',

  'check.alias.title': 'Alias authentication',
  'check.alias.noKey.detail': 'no key assigned, so nothing can authenticate',
  'check.alias.noKey.fix': 'Assign a key, or leave it like this if the account is parked.',
  'check.alias.noHost.detail': 'no hostname set, so the alias cannot resolve',
  'check.alias.noHost.fix': 'Set the host for this rule.',
  'check.alias.authenticated.detail': 'authenticated as {account}',
  'check.alias.permissionDenied.fix': 'The key is probably no longer registered on that account.',
  'check.alias.noOutput.detail': 'no output from ssh',

  'check.identitiesOnly.title': 'Keys offered',
  'check.identitiesOnly.off.detail': 'IdentitiesOnly is off: the agent will offer every key it has',
  'check.identitiesOnly.off.fix': 'Apply the pending changes to regenerate the ssh config.',
  'check.identitiesOnly.count.detail': '{count} identity files configured',
  'check.identitiesOnly.ok.detail': '{file}, IdentitiesOnly yes',

  'check.hostLocked.title': '{host} canonical URL lock',
  'check.hostLocked.ok.detail': 'Permission denied (publickey), as intended',
  'check.hostLocked.stillOffered.detail':
    'authenticated as {account}: a key is still being offered implicitly',
  'check.hostLocked.unexpected.detail': 'did not refuse as expected',
  'check.hostLocked.fail.fix': 'Check the lock block has IdentityFile none and IdentitiesOnly yes.',

  'check.authKey.title': 'Authentication key registration',
  'check.authKey.unreachable.detail': 'could not reach github.com',
  'check.authKey.listed.detail': 'listed on github.com/{user}.keys',
  'check.authKey.notListed.detail': 'not listed among the account keys',

  'check.signingKey.title': 'Signing key registration',
  'check.signingKey.unreachable.detail': 'could not reach the GitHub API',
  'check.signingKey.listed.detail': 'listed among the signing keys',
  'check.signingKey.notListed.detail': 'not a signing key: signed commits will show as Unverified',
  'check.signingKey.fix':
    'GitHub → Settings → SSH and GPG keys → New SSH key, type "Signing Key". The same key has to be added a second time.',

  'check.agentServes.title': 'Key availability in the agent',
  'check.agentServes.unreadable.detail': '{file} cannot be read',
  'check.agentServes.unreadable.fix': 'Export the public key from 1Password to that path.',
  'check.agentServes.ok.detail': 'the agent is offering this key',
  'check.agentServes.notOffered.detail': 'not offered (vaults enabled: {vaults})',
  'check.agentServes.notOffered.fix.vault': 'Enable the "{vault}" vault from the Keys tab.',
  'check.agentServes.notOffered.fix.generic': 'Enable the vault holding this item from the Keys tab.',

  'check.folderResolution.title': 'Folder resolution',
  'check.folderResolution.noRepo.detail': 'no repository here yet, nothing to probe',
  'check.folderResolution.mismatch.detail':
    'git reports "{system}" in {dir}, expected "{email}"',
  'check.folderResolution.mismatch.fix': 'Check no later rule also matches this folder.',
  'check.folderResolution.ok.detail': '{email} in {dir}',
  'check.folderResolution.towerMismatch.detail':
    'git says "{system}" but Tower\'s git says "{tower}"',
  'check.folderResolution.towerMismatch.fix':
    'Tower would commit as someone else: check its Git User Profiles.',

  'check.towerProfiles.title': 'Tower profile overrides',
  'check.towerProfiles.notInstalled.detail': 'Tower is not installed, or has no profiles',
  'check.towerProfiles.unreadable.detail': 'could not read the profiles file',
  'check.towerProfiles.none.detail': 'no user profiles defined',
  'check.towerProfiles.list.detail': '{count} profile(s): {list}',
  'check.towerProfiles.list.fix':
    'Harmless unless assigned to a repo. In Tower, check each repo uses the repository/global git config.',
  'check.towerProfiles.unexpectedFormat.detail': 'unexpected profiles format',

  'check.privateKeysOnDisk.title': 'Private keys on disk',
  'check.privateKeysOnDisk.clean.detail': '~/.ssh holds public keys only',
  'check.privateKeysOnDisk.list.detail': '{paths}',
  'check.privateKeysOnDisk.fix':
    'Import them into 1Password and delete the files. Deleting locally does not revoke them.',

  'import.note.noIncludeIf': 'no includeIf rules in {path}',
  'import.note.unexpectedInclude': 'ignored an include with an unexpected name: {path}',
  'import.note.unreadableIdentFile': '{file} is referenced by ~/.gitconfig but could not be read',
  'import.note.noHostBlock': '"{id}" has no matching Host block in ~/.ssh/config',
  'import.note.noHost': '"{id}" has no hostname yet',
  'import.note.noKey': '"{id}" has no key: nothing authenticates to it',
  'import.note.noEmail': '"{id}" has no commit email',

  'error.cli.scanTimeout': 'git-identity took too long to scan the home directory',
  'error.cli.applyTimeout': 'git-identity took too long to apply',
  'error.cli.notJson': 'git-identity --json returned something that is not JSON',
  'error.cli.failed': 'git-identity failed (exit {code}). Is it installed at {path}?{stderr}',

  'hint.onePassword.notInstalled': 'Install it with: brew install 1password-cli',
  'hint.onePassword.timeout': 'op did not answer in time.',
  'hint.onePassword.notConfigured':
    'Turn on 1Password → Settings → Developer → "Connect with 1Password CLI".',
  'error.onePassword.noPublicKeyField': 'the new item has no public key field',
  'error.onePassword.approvalTimeout':
    '1Password did not answer — was the approval prompt left unanswered?',
  'error.onePassword.commandFailed': 'op {command} failed',

  'apply.blocker.inFile': '{path}: {problem}',
  'error.apply.blocked': 'refusing to write, the plan is blocked:\n  {blockers}',
  'error.apply.nothingToWrite': 'nothing to write: the files already match the manifest',

  'error.managedRegion.unbalanced':
    'the managed markers in this file are unbalanced: fix or remove them before continuing',

  'error.paths.notAbsolute': '{what} is not an absolute path: {input}',
  'error.paths.outsideHome': '{what} is outside the home directory: {input}'
} as const

export default en

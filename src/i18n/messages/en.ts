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
  'error.paths.outsideHome': '{what} is outside the home directory: {input}',

  'nav.folders': 'Folders',
  'nav.keys': 'Keys',
  'nav.repos': 'Repositories',
  'nav.doctor': 'Doctor',
  'nav.changes': 'Changes',

  'dock.sectionsLabel': 'Sections',

  'status.ok': 'ok',
  'status.warn': 'warn',
  'status.fail': 'fail',
  'status.skip': 'skip',

  'app.announce.scanning': 'Scanning repositories…',
  'app.announce.runningDiagnostics': 'Running diagnostics…',
  'app.announce.writing': 'Writing changes…',
  'app.announce.loadFailed': 'Failed to load: {message}',
  'app.announce.applyFailed': 'Apply failed: {message}',
  'app.announce.scanFailed': 'Scan failed: {message}',
  'app.announce.wrote':
    'Wrote {written, plural, one {# file} other {# files}}{removed, plural, =0 {} other {, removed #}}.',

  'error.backendUnreachable': 'Could not reach the Tauri backend: {message}',

  'folders.action.add': 'Add folder',
  'folders.notice.importedTitle': 'Imported from the config already on disk.',
  'folders.removed.announce': 'Removed the rule for {folder}. Undo is available for a few seconds.',
  'folders.removed.notice': 'Removed the rule for <mono>{folder}</mono>.',
  'folders.restored.announce': 'Restored the rule for {folder}.',
  'folders.pendingDelete.undo': 'Undo',
  'folders.rules.count': 'Rules · {count} · last match wins',
  'folders.editor.title': 'New rule',
  'folders.empty.noRules': 'No rules yet. Add a folder to get started.',
  'folders.row.moveEarlier': 'Move earlier',
  'folders.row.moveLater': 'Move later',
  'folders.row.edit': 'Edit this rule',
  'folders.row.remove': 'Remove this rule',
  'folders.noName': 'no name',
  'folders.noEmail': 'no email',
  'folders.noKey': 'no key',
  'folders.row.everythingElseSuffix': ' · everything else',
  'folders.fallback.title': 'Everywhere else',
  'folders.fallback.sub': 'folders no rule covers',
  'folders.fallback.behaviourLabel': 'Behaviour',
  'folders.fallback.refuse': 'Refuse to commit',
  'folders.fallback.useRule': 'Use a rule',
  'folders.fallback.assigned': 'Any repository without a more specific rule commits as {email}.',
  'folders.fallback.refused':
    'git refuses to commit where no rule matches, instead of using whatever identity is around. Repositories outside your home directory are always in this case.',

  'folderEditor.folders.label': 'Folders',
  'folderEditor.folders.hint': 'recursive; a deeper folder can override this one',
  'folderEditor.name.label': 'Name',
  'folderEditor.email.label': 'Email',
  'folderEditor.email.hint': 'must exist on the account, or commits are not attributed',
  'folderEditor.email.placeholder': 'you@example.com',
  'folderEditor.key.label': 'SSH key',
  'folderEditor.key.hint': 'only the keys you imported appear here',
  'folderEditor.key.noneOption': 'No key — nothing authenticates',
  'folderEditor.key.importFirst': 'Import a key from the Keys tab first.',
  'folderEditor.host.label': 'Host',
  'folderEditor.host.hint': 'github.com, gitlab.com, or your server',
  'folderEditor.host.placeholder': 'github.com',
  'folderEditor.signing.label': 'Sign commits',
  'folderEditor.signing.needsKey': 'needs a key',
  'folderEditor.signing.description': 'sign commits and tags with this key',
  'folderEditor.alias.label': 'SSH alias',
  'folderEditor.alias.hint': 'the Host entry generated in ~/.ssh/config',
  'folderEditor.ruleId.label': 'Rule id',
  'folderEditor.ruleId.hint': "names the generated ident-'<id>'.gitconfig",
  'folderEditor.rewriteRemotes.label': 'Rewrite remotes',
  'folderEditor.rewriteRemotes.description': 'point canonical URLs at the alias automatically',
  'folderEditor.emptyEmail.defaultName': 'Name',
  'folderEditor.emptyEmail.notice':
    "With no email this rule does not make git refuse to commit — a broader rule still supplies one, so you get commits authored <mono>{name}</mono> '<>'.",
  'folderEditor.action.done': 'Done',
  'folderEditor.action.cancel': 'Cancel',
  'folderEditor.action.hideAdvanced': 'Hide advanced',
  'folderEditor.action.advanced': 'Advanced',

  'folderEditor.folderList.onlyOneRemaining': 'a rule needs at least one folder',
  'folderEditor.folderList.remove': 'remove',
  'folderEditor.folderList.placeholder': '~/dev/client-name/',
  'folderEditor.folderList.add': 'Add',

  'doctor.action.run': 'Run checks',
  'doctor.action.running': 'Running…',
  'doctor.empty.running': 'Running every check against your configuration…',
  'doctor.empty.idle':
    "Click Run checks to test your configuration against what's actually true on disk, in the agent, and on the server — and see what's wrong, what's worth a second look, and what's already correct.",
  'doctor.group.failing.title': 'Failing',
  'doctor.group.failing.sub': 'wrong right now',
  'doctor.group.worthKnowing.title': 'Worth knowing',
  'doctor.group.worthKnowing.sub': 'deliberate choices worth re-reading',
  'doctor.group.passing.title': 'Passing',
  'doctor.group.passing.sub': 'already correct',
  'doctor.group.inconclusive.title': 'Inconclusive',
  'doctor.group.inconclusive.sub': 'usually a flaky network',
  'doctor.group.sub': '{count} · {sub}',

  'repos.action.align': 'Align',
  'repos.action.alignCount': 'Align {count} {count, plural, one {repository} other {repositories}}',
  'repos.action.aligning': 'Aligning…',
  'repos.action.rescan': 'Rescan',
  'repos.action.scanning': 'Scanning…',
  'repos.action.tryAgain': 'Try again',
  'repos.outcome.backedUp':
    'Original remotes were backed up to ~/.config/git/ before anything was rewritten.',
  'repos.empty.scanning': 'Walking the home directory, repository by repository…',
  'repos.empty.idle':
    "Click Rescan to walk every repository under your home directory, match it to a rule, and see what git-identity would change, then Align to have the CLI write it. Both are performed by the git-identity CLI, which this app calls — make sure it's installed first.",
  'repos.toAlign.title': 'To align',
  'repos.toAlign.sub': "{toUpdate} to update · {aligned} already fine · {skipped} on git-identity''s skip list",
  'repos.toAlign.allAligned': 'Everything already points at the right alias.',
  'repos.toAlign.notWritten': 'not written',
  'repos.toAlign.localConfigSwitch':
    "also write into each repo''s local config, for GUI clients that ignore includeIf",
  'repos.stranded.title': 'Cannot authenticate',
  'repos.stranded.sub': 'canonical URL on a locked host, with no alias for that folder',
  'repos.stranded.description':
    'Give that account its own folder rule, or point the remote at an existing alias. Leaving it is a choice too: it fails loudly instead of using a key that happens to work.',
  'repos.withoutRule.title': 'No rule',
  'repos.withoutRule.sub': 'git refuses to commit here'
} as const

export default en

<div align="center">

<img src="docs/logo.svg" alt="" width="110" />

# Chameleon

**A different git identity for every folder.**

Which identity a folder commits as, which SSH key authenticates it,
and whether any of that is actually true right now.

<img src="docs/folders.png" alt="The Folders screen: a rule per folder, each with a name, an email and a key" width="860" />

</div>

---

## Why

A per-folder git identity lives in four files that have to stay consistent by
hand — `~/.ssh/config`, `~/.gitconfig`, `~/.config/git/ident-*.gitconfig` and
`~/.ssh/allowed_signers` — and every way it breaks is quiet:

- an `includeIf` in the wrong order changes the author of your commits without
  a word
- an empty email does not stop a commit, it produces one authored `Name <>`
- a key registered on GitHub for login but **not** for signing makes every
  signed commit show up as *Unverified*, which looks perfectly fine locally
- a key in a 1Password vault the agent was never told to serve is simply never
  offered, and the only symptom is an unexplained `Permission denied`

Chameleon makes all of that visible, editable, and checkable.

## The model

**A folder decides who you are.** A rule is a folder plus a name, an email and
an SSH key. Rules are recursive and the last matching one wins, so
`~/dev/clients/` can be overridden by `~/dev/clients/acme/` further down.

Two things follow, and they are settings in the UI rather than trivia in a file:

- **Everywhere else** is not a separate option. It is simply whether a rule owns
  `~`. Give it to a rule and that becomes your default; give it to nobody and
  git refuses to commit where nothing matches, instead of quietly using
  whatever identity happens to be around.
- **Only the keys you import exist.** Your agent may hold a dozen; the app shows
  the ones you chose and ignores the rest.

A rule can cover several folders, which is how two folders share one identity
instead of duplicating it.

## Keys

<img src="docs/keys.png" alt="The Keys screen: imported keys, and the ones still available in the agent" width="860" />

Reading keys goes through the SSH agent, which needs no sign-in. The `op` CLI
is only needed to create a key or list vaults, and keys created here are
generated **inside** 1Password — only the public half is ever written to disk,
for `IdentityFile` to point at.

The agent only serves vaults enabled in `~/.config/1Password/ssh/agent.toml`,
and that list is editable here. Editing it is the smallest possible surgery:
one `[[ssh-keys]]` block appended or removed, with 1Password's own header left
untouched.

## Doctor

<img src="docs/doctor.png" alt="The Doctor screen: failing and passing checks with the fix for each" width="860" />

Each check replaces something you would otherwise have to remember and type.
Two of them cannot be seen locally at all:

- whether the key is registered on the server **for signing** as well as for
  login — two separate lists on GitHub
- whether Tower's own bundled git resolves the same identity yours does, which
  is the difference between your terminal and your GUI committing as different
  people

## Changes

<img src="docs/changes.png" alt="The Changes screen: a unified diff of every file that would be written" width="860" />

Nothing is written until you ask. You get the full diff first, then on apply:

1. every changed file is copied into `~/.config/chameleon/backups/<timestamp>/`
   with an index recording whether the file existed at all — that flag is what
   lets a restore undo a *creation*, not just an edit
2. the manifest is saved
3. the files are written, permissions untouched

A restore puts every byte back. Applying twice is a no-op.

**Writes are confined.** `~/.ssh/config` and `~/.gitconfig` hold things this app
does not own — the OrbStack include that must stay above every `Host` block,
your `Host *` agent line, your servers. So only the region between the markers
is ever replaced:

```
# >>> chameleon:begin - generated, do not edit by hand >>>
# <<< chameleon:end <<<
```

Hand-written blocks the manifest now owns are pulled into that region on the
first apply — otherwise OpenSSH, which honours the *first* matching `Host`
block, would keep using the old one and the generated region would be dead
config. Comments are never deleted, even the ones sitting right above an
absorbed block: a stale comment is a smaller problem than a lost one.

## Security

The frontend holds the logic but none of the authority. The Rust side exposes
six commands — `home_dir`, `read_text`, `read_dir`, `path_exists`, `write_text`,
`remove_file`, `run_command` — and enforces the two boundaries that matter:

- every path must resolve inside the home directory, checked lexically so a
  `../..` in a hand-edited manifest cannot escape
- every command must be in the allowlist in `src-tauri/src/lib.rs`

No shell is ever involved: arguments are passed as a vector. No filesystem or
shell plugin is enabled, so there is no blanket access to grant in the
capability file. **Private keys are never read** — only `.pub` files, agent
output, and the first 64 bytes of a file to tell one kind of key from the other.

## Build

```bash
npm install
npm run dev     # dev window, Vite behind it
npm run build   # Chameleon.app, signed ad-hoc, for this machine
```

Requires Node 20+, Rust 1.92+ and the Xcode command line tools. macOS only:
it talks to the 1Password agent, Tower, and `plutil`.

## Tests

```bash
npm run apply-test   # the write path end to end, in a throwaway $HOME
npm run test:rust    # the path boundary and the command allowlist
npm run selftest     # the same logic in the terminal, against your real config, writes nothing
npm run typecheck
```

`apply-test` is the one that matters before trusting a build: it copies your
real config into a temporary home, applies, and asserts that your own content
survived, that `ssh -G` resolves identically to the original, that a second
apply changes nothing, and that a restore is byte-identical.

## Design notes

Five colours, each with one job. Ink `#030407` is the floor and indigo
`#18163C` is everything raised off it, so the surface ramp is a blend of the
two rather than invented greys. Blue `#1558C9` carries actions and structure.
Lime `#D4FF24` is spent only on the one thing that matters on a screen. Clay
`#D1684B` is the only colour allowed to mean something is wrong — warnings and
errors share it deliberately, differing by weight and icon rather than hue, so
nothing competes with lime for attention.

Icons are Boxicons duotone, composed from the `basic` and `filled` sets at build
time: Boxicons renders duotone by layering the two rather than shipping a third,
so nothing is fetched at runtime.

Navigation is a magnifying dock, in the macOS sense — items swell as the pointer
nears them, driven by a spring so the motion keeps momentum when the pointer
changes direction. The active section carries a lime dot, the same language
macOS uses for a running app.

## The `git-identity` CLI

The repository scanner is not reimplemented here. `git-identity` already walks
the repos, maps hosts to aliases, finds remotes that can no longer
authenticate, handles the skip list and writes the backups; the app calls it
with `--json`. One implementation of those rules, two front ends, and the CLI
keeps working on its own.

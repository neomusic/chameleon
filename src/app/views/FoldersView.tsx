import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  defaultProfile,
  findKey,
  folderRules,
  HOME_FOLDER,
  normalizeFolder,
  type Manifest,
  type Profile
} from '@shared/manifest'
import type { Check } from '@shared/types'
import { Icon } from '../icons'
import { Card, Field, Notice, Segmented, Status, Toolbar } from '../ui'
import { FolderEditor } from './FolderEditor'

/**
 * The rule currently open in the editor. This used to be local state here,
 * which meant switching tabs — App.tsx unmounts this whole view rather than
 * hiding it — threw an in-progress draft away with no warning. It now lives
 * in App and is simply handed down, so a trip to another tab and back finds
 * the draft exactly as it was left. `index` is -1 for a new rule that has
 * not been added to the manifest yet.
 */
export interface EditingState {
  index: number
  draft: Profile
}

/**
 * A rule removed a moment ago, kept around only long enough to be undone.
 * `index` is where it lived in `manifest.profiles`, so Undo can splice it
 * back into that exact spot instead of tacking it onto the end, which would
 * quietly reorder every rule below it on top of the mistake being fixed.
 */
interface PendingDelete {
  id: number
  profile: Profile
  index: number
}

/** How long a removed rule stays undoable. Long enough to notice and react
 * to, short enough that the list doesn't accumulate stale offers forever. */
const UNDO_WINDOW_MS = 8000

export function FoldersView({
  manifest,
  checks,
  notes,
  validate,
  onChange,
  editing,
  onEditingChange,
  onAnnounce
}: {
  manifest: Manifest
  checks: Check[]
  notes: string[]
  validate: (manifest: Manifest) => string[]
  onChange: (manifest: Manifest) => void
  editing: EditingState | undefined
  onEditingChange: (editing: EditingState | undefined) => void
  onAnnounce: (message: string) => void
}): ReactNode {
  const rules = folderRules(manifest)
  const fallback = defaultProfile(manifest)

  // One entry per rule that's been removed and not yet either confirmed gone
  // (its timer ran out) or brought back (Undo). An array rather than a
  // single slot: with room for only one, deleting a second rule before the
  // first one's timer finished would silently throw away the first one's
  // only way back.
  const [pendingDeletes, setPendingDeletes] = useState<PendingDelete[]>([])
  const nextDeleteId = useRef(0)
  const deleteTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  // F19: "Add folder" always inserts its card above the rule list, and an
  // existing rule's editor expands the row it's already attached to — both
  // can land outside the viewport if the list happens to be scrolled, at
  // which point the button or the click looks like it did nothing at all.
  // Two refs rather than one, because the right thing to scroll into view
  // is different for the two cases: the "New rule" card does not exist
  // until the moment it opens, so the whole card is what needs revealing —
  // but an existing rule's row is (by definition — it was just clicked)
  // already visible before its editor expands, so scrolling the *whole*
  // now-much-taller card would move the viewport even when nothing was
  // actually wrong, dragging a short list's worth of perfectly visible
  // content around for no reason every time anyone edits a rule. Scrolling
  // the row itself is a no-op when it's already in view (the common case)
  // and only engages when the row — not the editor it's about to grow —
  // was itself sitting near enough to the edge to need it, which is the
  // literal failure this fixes: a rule so close to the bottom that opening
  // it gave no visible sign anything had happened.
  //
  // Only one of the two is ever relevant at a time, since `editing.index`
  // names a single card (-1, or one rule), and the effect keys on that
  // index rather than on `editing` itself so that typing into the open
  // draft — which replaces `editing` with a new object every keystroke but
  // keeps the same index — never yanks the scroll position out from under
  // someone mid-sentence.
  const editorRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!editing) return
    if (editing.index === -1) editorRef.current?.scrollIntoView({ block: 'nearest' })
    else rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [editing?.index])

  const commit = (): void => {
    if (!editing) return
    const profiles = [...manifest.profiles]
    if (editing.index === -1) profiles.push(editing.draft)
    else profiles[editing.index] = editing.draft
    onChange({ ...manifest, profiles })
    onEditingChange(undefined)
  }

  const candidate = editing
    ? {
        ...manifest,
        profiles:
          editing.index === -1
            ? [...manifest.profiles, editing.draft]
            : manifest.profiles.map((p, at) => (at === editing.index ? editing.draft : p))
      }
    : manifest

  const move = (index: number, delta: number): void => {
    const target = index + delta
    if (target < 0 || target >= manifest.profiles.length) return
    const profiles = [...manifest.profiles]
    const [moved] = profiles.splice(index, 1)
    if (moved) profiles.splice(target, 0, moved)
    onChange({ ...manifest, profiles })
  }

  // Removing a rule is immediate, with no "are you sure" — Undo is what
  // makes that safe, not a dialog. The rule leaves the manifest right away,
  // so the list below reflects the removal instantly, and a record of where
  // it sat is parked in pendingDeletes in case the click was a mistake.
  const removeRule = (index: number): void => {
    const profile = manifest.profiles[index]
    if (!profile) return
    const id = nextDeleteId.current++
    onChange({ ...manifest, profiles: manifest.profiles.filter((_u, at) => at !== index) })

    // The editor tracks a profile by its index into manifest.profiles.
    // Removing a row earlier in the list shifts every later index down by
    // one; without correcting for that, an editor left open on some other
    // rule would silently start showing — and saving over — whatever rule
    // happened to slide into the gap. Closing it outright is simplest and
    // safest for the row actually being removed.
    if (editing) {
      if (editing.index === index) onEditingChange(undefined)
      else if (editing.index > index) onEditingChange({ ...editing, index: editing.index - 1 })
    }

    setPendingDeletes((current) => [...current, { id, profile, index }])
    const timer = setTimeout(() => {
      setPendingDeletes((current) => current.filter((pending) => pending.id !== id))
    }, UNDO_WINDOW_MS)
    deleteTimers.current.set(id, timer)
    onAnnounce(
      `Removed the rule for ${profile.folders[0] ?? profile.id}. Undo is available for a few seconds.`
    )
  }

  const undoDelete = (id: number): void => {
    const entry = pendingDeletes.find((pending) => pending.id === id)
    if (!entry) return
    const timer = deleteTimers.current.get(id)
    if (timer) clearTimeout(timer)
    deleteTimers.current.delete(id)
    setPendingDeletes((current) => current.filter((pending) => pending.id !== id))

    const profiles = [...manifest.profiles]
    profiles.splice(Math.min(entry.index, profiles.length), 0, entry.profile)
    onChange({ ...manifest, profiles })

    // Inverse of the shift removeRule applied: re-inserting at entry.index
    // pushes whatever is currently at or after that position one slot later,
    // so an open editor sitting at or past it has to move with it to keep
    // pointing at the same rule.
    if (editing && editing.index >= entry.index) {
      onEditingChange({ ...editing, index: editing.index + 1 })
    }

    onAnnounce(`Restored the rule for ${entry.profile.folders[0] ?? entry.profile.id}.`)
  }

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          onClick={() => onEditingChange({ index: -1, draft: blankProfile(manifest) })}
        >
          <Icon name="plus" size={15} />
          Add folder
        </button>
      </Toolbar>

      {notes.length > 0 ? (
        <Notice>
          <strong>Imported from the config already on disk.</strong>
          <ul style={{ margin: '5px 0 0', paddingLeft: 16 }}>
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {pendingDeletes.map((entry) => (
        <Notice key={entry.id}>
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              Removed the rule for{' '}
              <span className="mono">{entry.profile.folders[0] ?? entry.profile.id}</span>.
            </span>
            <button className="btn sm" onClick={() => undoDelete(entry.id)}>
              <Icon name="refresh" size={14} />
              Undo
            </button>
          </div>
        </Notice>
      ))}

      <Fallback manifest={manifest} fallback={fallback} onChange={onChange} />

      <p className="eyebrow">
        Rules · {rules.length} · last match wins
      </p>

      {editing?.index === -1 ? (
        <div ref={editorRef}>
          <Card title="New rule" icon="folderOpen">
            <FolderEditor
              draft={editing.draft}
              manifest={manifest}
              errors={validate(candidate)}
              onChange={(draft) => onEditingChange({ ...editing, draft })}
              onSave={commit}
              onCancel={() => onEditingChange(undefined)}
            />
          </Card>
        </div>
      ) : null}

      {rules.length === 0 ? (
        <Card>
          <p className="empty">No rules yet. Add a folder to get started.</p>
        </Card>
      ) : null}

      {rules.map((rule) => {
        const open = editing?.index === rule.profileIndex
        const own = checks.filter((check) => check.profileId === rule.profile.id)
        const worst = worstStatus(own)
        const key = findKey(manifest, rule.profile.key)
        const isFallback = normalizeFolder(rule.folder) === normalizeFolder(HOME_FOLDER)

        return (
          <Card key={`${rule.profile.id}:${rule.folder}`}>
            <div className="row" ref={open ? rowRef : undefined}>
              <Icon name={open ? 'folderOpen' : 'folder'} size={17} />
              <div className="grow">
                <div className="mono">
                  {rule.folder}
                  {isFallback ? <span className="faint"> · everything else</span> : null}
                </div>
                <div className="dim" style={{ marginTop: 2 }}>
                  {rule.profile.name || <span className="faint">no name</span>}
                  {' · '}
                  {rule.profile.email || <span className="faint">no email</span>}
                </div>
              </div>

              <span className={key ? 'chip key' : 'chip none'}>
                <Icon name="key" size={13} />
                {key?.label ?? 'no key'}
              </span>
              {own.length > 0 ? <Status status={worst} /> : null}

              <button
                className="btn ghost sm row-action"
                title="Move earlier"
                aria-label="Move earlier"
                disabled={rule.profileIndex === 0}
                onClick={() => move(rule.profileIndex, -1)}
              >
                <Icon name="up" size={15} />
              </button>
              <button
                className="btn ghost sm row-action"
                title="Move later"
                aria-label="Move later"
                disabled={rule.profileIndex === manifest.profiles.length - 1}
                onClick={() => move(rule.profileIndex, 1)}
              >
                <Icon name="down" size={15} />
              </button>
              {/* The only one of the four with no title/aria-label at all —
                  its icon has no <title> either, so a screen reader had
                  nothing to announce but "button" for the only way to open
                  the editor. Matching its three siblings fixes that. */}
              <button
                className="btn ghost sm row-action"
                title="Edit this rule"
                aria-label="Edit this rule"
                onClick={() =>
                  onEditingChange(
                    open
                      ? undefined
                      : { index: rule.profileIndex, draft: { ...rule.profile } }
                  )
                }
              >
                <Icon name="pencil" size={15} />
              </button>
              <button
                className="btn ghost danger sm row-action"
                title="Remove this rule"
                aria-label="Remove this rule"
                onClick={() => removeRule(rule.profileIndex)}
              >
                <Icon name="trash" size={15} />
              </button>
            </div>

            {open && editing ? (
              <FolderEditor
                draft={editing.draft}
                manifest={manifest}
                errors={validate(candidate)}
                onChange={(draft) => onEditingChange({ ...editing, draft })}
                onSave={commit}
                onCancel={() => onEditingChange(undefined)}
              />
            ) : (
              own
                .filter((check) => check.status === 'fail')
                .map((check) => (
                  // F20: this row's own chip already says "fail" in clay
                  // one row up (on the rule row's Status chip) — the icon
                  // here used to render in the default blue duotone
                  // regardless, which reads as a structural icon rather
                  // than the same severity. `.row.fail` carries the colour
                  // down to the icon's `currentColor` front layer and, via
                  // `.icon.fail .icon-back`, to its tinted back layer too,
                  // the same two-layer override `.icon.accent` already
                  // uses for lime — just the clay token instead.
                  <div className="row top fail" key={check.id}>
                    <Icon name="alert" size={15} className="fail" />
                    <div className="grow">
                      <div>{check.title}</div>
                      <div className="faint wrap">{check.detail}</div>
                      {check.fix ? <div className="dim wrap">→ {check.fix}</div> : null}
                    </div>
                  </div>
                ))
            )}
          </Card>
        )
      })}
    </>
  )
}

/**
 * What happens in a folder no rule covers. It is not a separate setting: it is
 * simply whether some rule owns `~`, which keeps one answer in one place.
 */
function Fallback({
  manifest,
  fallback,
  onChange
}: {
  manifest: Manifest
  fallback: Profile | undefined
  onChange: (manifest: Manifest) => void
}): ReactNode {
  const withoutHome = (profiles: Profile[]): Profile[] =>
    profiles
      .map((profile) => ({
        ...profile,
        folders: profile.folders.filter(
          (folder) => normalizeFolder(folder) !== normalizeFolder(HOME_FOLDER)
        )
      }))
      .filter((profile) => profile.folders.length > 0)

  const assign = (id: string): void => {
    const profiles = withoutHome(manifest.profiles).map((profile) =>
      profile.id === id ? { ...profile, folders: [HOME_FOLDER, ...profile.folders] } : profile
    )
    onChange({ ...manifest, profiles })
  }

  return (
    <Card title="Everywhere else" icon="cog" sub="folders no rule covers">
      <div className="card-body">
        <Field label="Behaviour">
          <Segmented
            value={fallback ? 'profile' : 'error'}
            options={[
              { value: 'error', label: 'Refuse to commit' },
              { value: 'profile', label: 'Use a rule' }
            ]}
            onChange={(mode) => {
              if (mode === 'error') onChange({ ...manifest, profiles: withoutHome(manifest.profiles) })
              else {
                const first = manifest.profiles[0]
                if (first) assign(first.id)
              }
            }}
          />
          {fallback ? (
            <select value={fallback.id} onChange={(event) => assign(event.target.value)}>
              {manifest.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.id} — {profile.email || 'no email'}
                </option>
              ))}
            </select>
          ) : null}
          <span className="faint">
            {fallback
              ? `Any repository without a more specific rule commits as ${fallback.email || fallback.id}.`
              : 'git refuses to commit where no rule matches, instead of using whatever identity is around. Repositories outside your home directory are always in this case.'}
          </span>
        </Field>
      </div>
    </Card>
  )
}

function blankProfile(manifest: Manifest): Profile {
  const n = manifest.profiles.length + 1
  return {
    id: `rule-${n}`,
    name: manifest.profiles[0]?.name ?? '',
    email: '',
    folders: ['~/dev/'],
    host: 'github.com',
    alias: `github-${n}`,
    key: null,
    signing: false,
    rewriteRemotes: true
  }
}

function worstStatus(checks: Check[]): Check['status'] {
  for (const status of ['fail', 'warn', 'ok'] as const) {
    if (checks.some((check) => check.status === status)) return status
  }
  return 'skip'
}

import { useState, type ReactNode } from 'react'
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

export function FoldersView({
  manifest,
  checks,
  notes,
  validate,
  onChange
}: {
  manifest: Manifest
  checks: Check[]
  notes: string[]
  validate: (manifest: Manifest) => string[]
  onChange: (manifest: Manifest) => void
}): ReactNode {
  const [editing, setEditing] = useState<{ index: number; draft: Profile }>()
  const rules = folderRules(manifest)
  const fallback = defaultProfile(manifest)

  const commit = (): void => {
    if (!editing) return
    const profiles = [...manifest.profiles]
    if (editing.index === -1) profiles.push(editing.draft)
    else profiles[editing.index] = editing.draft
    onChange({ ...manifest, profiles })
    setEditing(undefined)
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

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          onClick={() => setEditing({ index: -1, draft: blankProfile(manifest) })}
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

      <Fallback manifest={manifest} fallback={fallback} onChange={onChange} />

      <p className="eyebrow">
        Rules · {rules.length} · last match wins
      </p>

      {editing?.index === -1 ? (
        <Card title="New rule" icon="folderOpen">
          <FolderEditor
            draft={editing.draft}
            manifest={manifest}
            errors={validate(candidate)}
            onChange={(draft) => setEditing({ ...editing, draft })}
            onSave={commit}
            onCancel={() => setEditing(undefined)}
          />
        </Card>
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
            <div className="row">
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
                  setEditing(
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
                onClick={() =>
                  onChange({
                    ...manifest,
                    profiles: manifest.profiles.filter((_u, at) => at !== rule.profileIndex)
                  })
                }
              >
                <Icon name="trash" size={15} />
              </button>
            </div>

            {open && editing ? (
              <FolderEditor
                draft={editing.draft}
                manifest={manifest}
                errors={validate(candidate)}
                onChange={(draft) => setEditing({ ...editing, draft })}
                onSave={commit}
                onCancel={() => setEditing(undefined)}
              />
            ) : (
              own
                .filter((check) => check.status === 'fail')
                .map((check) => (
                  <div className="row top" key={check.id}>
                    <Icon name="alert" size={15} />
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

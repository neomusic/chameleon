import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { richTags } from '@i18n/rich'
import { validateManifest } from '@lib/manifest'
import type { Msg } from '@shared/message'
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
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Field, Formatted, Notice, Segmented, Status, Toolbar } from '../ui'
import { FolderEditor } from './FolderEditor'

interface PendingDelete {
  id: number
  profile: Profile
  index: number
}

const UNDO_WINDOW_MS = 8000

export const FoldersView = (): ReactNode => {
  const intl = useIntl()
  const { manifest, checks, notes, setManifest, editing, setEditing, announce } = useAppState()

  const [pendingDeletes, setPendingDeletes] = useState<PendingDelete[]>([])
  const nextDeleteId = useRef(0)
  const deleteTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const editorRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!editing) return
    if (editing.index === -1) editorRef.current?.scrollIntoView({ block: 'nearest' })
    else rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [editing?.index])

  if (!manifest) return <Empty>loading…</Empty>

  const onChange = setManifest
  const onEditingChange = setEditing
  const onAnnounce = announce
  const validate = (candidate: Manifest): Msg[] => validateManifest(candidate).errors

  const rules = folderRules(manifest)
  const fallback = defaultProfile(manifest)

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

  const removeRule = (index: number): void => {
    const profile = manifest.profiles[index]
    if (!profile) return
    const id = nextDeleteId.current++
    onChange({ ...manifest, profiles: manifest.profiles.filter((_u, at) => at !== index) })

    if (editing) {
      if (editing.index === index) onEditingChange(undefined)
      else if (editing.index > index) onEditingChange({ ...editing, index: editing.index - 1 })
    }

    setPendingDeletes((current) => [...current, { id, profile, index }])
    const timer = setTimeout(() => {
      setPendingDeletes((current) => current.filter((pending) => pending.id !== id))
    }, UNDO_WINDOW_MS)
    deleteTimers.current.set(id, timer)
    onAnnounce({
      id: 'folders.removed.announce',
      values: { folder: profile.folders[0] ?? profile.id }
    })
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

    if (editing && editing.index >= entry.index) {
      onEditingChange({ ...editing, index: editing.index + 1 })
    }

    onAnnounce({
      id: 'folders.restored.announce',
      values: { folder: entry.profile.folders[0] ?? entry.profile.id }
    })
  }

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          onClick={() => onEditingChange({ index: -1, draft: blankProfile(manifest) })}
        >
          <Icon name="plus" size={15} />
          <FormattedMessage id="folders.action.add" />
        </button>
      </Toolbar>

      {notes.length > 0 ? (
        <Notice>
          <strong>
            <FormattedMessage id="folders.notice.importedTitle" />
          </strong>
          <ul style={{ margin: '5px 0 0', paddingLeft: 16 }}>
            {notes.map((note, index) => (
              <li key={`${note.id}:${index}`}>
                <Formatted msg={note} />
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {pendingDeletes.map((entry) => (
        <Notice key={entry.id}>
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              <FormattedMessage
                id="folders.removed.notice"
                values={{ folder: entry.profile.folders[0] ?? entry.profile.id, ...richTags }}
              />
            </span>
            <button className="btn sm" onClick={() => undoDelete(entry.id)}>
              <Icon name="refresh" size={14} />
              <FormattedMessage id="folders.pendingDelete.undo" />
            </button>
          </div>
        </Notice>
      ))}

      <Fallback manifest={manifest} fallback={fallback} onChange={onChange} />

      <p className="eyebrow">
        <FormattedMessage id="folders.rules.count" values={{ count: rules.length }} />
      </p>

      {editing?.index === -1 ? (
        <div ref={editorRef}>
          <Card title={intl.formatMessage({ id: 'folders.editor.title' })} icon="folderOpen">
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
          <p className="empty">
            <FormattedMessage id="folders.empty.noRules" />
          </p>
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
                  {isFallback ? (
                    <span className="faint">
                      <FormattedMessage id="folders.row.everythingElseSuffix" />
                    </span>
                  ) : null}
                </div>
                <div className="dim" style={{ marginTop: 2 }}>
                  {rule.profile.name || (
                    <span className="faint">
                      <FormattedMessage id="folders.noName" />
                    </span>
                  )}
                  {' · '}
                  {rule.profile.email || (
                    <span className="faint">
                      <FormattedMessage id="folders.noEmail" />
                    </span>
                  )}
                </div>
              </div>

              <span className={key ? 'chip key' : 'chip none'}>
                <Icon name="key" size={13} />
                {key?.label ?? intl.formatMessage({ id: 'folders.noKey' })}
              </span>
              {own.length > 0 ? <Status status={worst} /> : null}

              <button
                className="btn ghost sm row-action"
                title={intl.formatMessage({ id: 'folders.row.moveEarlier' })}
                aria-label={intl.formatMessage({ id: 'folders.row.moveEarlier' })}
                disabled={rule.profileIndex === 0}
                onClick={() => move(rule.profileIndex, -1)}
              >
                <Icon name="up" size={15} />
              </button>
              <button
                className="btn ghost sm row-action"
                title={intl.formatMessage({ id: 'folders.row.moveLater' })}
                aria-label={intl.formatMessage({ id: 'folders.row.moveLater' })}
                disabled={rule.profileIndex === manifest.profiles.length - 1}
                onClick={() => move(rule.profileIndex, 1)}
              >
                <Icon name="down" size={15} />
              </button>
              <button
                className="btn ghost sm row-action"
                title={intl.formatMessage({ id: 'folders.row.edit' })}
                aria-label={intl.formatMessage({ id: 'folders.row.edit' })}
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
                title={intl.formatMessage({ id: 'folders.row.remove' })}
                aria-label={intl.formatMessage({ id: 'folders.row.remove' })}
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
                  <div className="row top fail" key={check.id}>
                    <Icon name="alert" size={15} className="fail" />
                    <div className="grow">
                      <div>
                        <Formatted msg={check.title} />
                      </div>
                      <div className="faint wrap">
                        <Formatted msg={check.detail} />
                      </div>
                      {check.fix ? (
                        <div className="dim wrap">
                          → <Formatted msg={check.fix} />
                        </div>
                      ) : null}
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

const Fallback = ({
  manifest,
  fallback,
  onChange
}: {
  manifest: Manifest
  fallback: Profile | undefined
  onChange: (manifest: Manifest) => void
}): ReactNode => {
  const intl = useIntl()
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

  const noEmail = intl.formatMessage({ id: 'folders.noEmail' })

  return (
    <Card
      title={intl.formatMessage({ id: 'folders.fallback.title' })}
      icon="cog"
      sub={intl.formatMessage({ id: 'folders.fallback.sub' })}
    >
      <div className="card-body">
        <Field label={intl.formatMessage({ id: 'folders.fallback.behaviourLabel' })}>
          <Segmented
            value={fallback ? 'profile' : 'error'}
            options={[
              { value: 'error', label: intl.formatMessage({ id: 'folders.fallback.refuse' }) },
              { value: 'profile', label: intl.formatMessage({ id: 'folders.fallback.useRule' }) }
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
                  {profile.id} — {profile.email || noEmail}
                </option>
              ))}
            </select>
          ) : null}
          <span className="faint">
            {fallback ? (
              <FormattedMessage
                id="folders.fallback.assigned"
                values={{ email: fallback.email || fallback.id }}
              />
            ) : (
              <FormattedMessage id="folders.fallback.refused" />
            )}
          </span>
        </Field>
      </div>
    </Card>
  )
}

const blankProfile = (manifest: Manifest): Profile => {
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

const worstStatus = (checks: Check[]): Check['status'] => {
  for (const status of ['fail', 'warn', 'ok'] as const) {
    if (checks.some((check) => check.status === status)) return status
  }
  return 'skip'
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { richTags } from '@i18n/rich'
import { validateManifest } from '@lib/manifest'
import { DEFAULT_PROFILE_FOLDER, DEFAULT_PROFILE_HOST } from '@config/manifest'
import { HOME_FOLDER } from '@config/paths'
import { UNDO_WINDOW_MS } from '@config/timeouts'
import type { Msg } from '@models/message'
import { findKey, folderRules, normalizeFolder } from '@shared/manifest'
import { CheckStatus, type Check } from '@models/checks'
import type { Manifest, Profile } from '@models/manifest'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Formatted, Notice, Status, Toolbar } from '../ui'
import { FolderEditor } from './FolderEditor'

interface PendingDelete {
  id: number
  profile: Profile
  index: number
}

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
                .filter((check) => check.status === CheckStatus.Fail)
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

const blankProfile = (manifest: Manifest): Profile => {
  const n = manifest.profiles.length + 1
  return {
    id: `rule-${n}`,
    name: manifest.profiles[0]?.name ?? '',
    email: '',
    folders: [DEFAULT_PROFILE_FOLDER],
    host: DEFAULT_PROFILE_HOST,
    alias: `github-${n}`,
    key: null,
    signing: false,
    rewriteRemotes: true
  }
}

const worstStatus = (checks: Check[]): Check['status'] => {
  for (const status of [CheckStatus.Fail, CheckStatus.Warn, CheckStatus.Ok]) {
    if (checks.some((check) => check.status === status)) return status
  }
  return CheckStatus.Skip
}

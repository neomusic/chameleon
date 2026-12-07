import { useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { createSshKey, listVaults, writePublicKey } from '@lib/onepassword'
import { UNDO_WINDOW_MS } from '@config/timeouts'
import { messageOf } from '@shared/message'
import type { Msg } from '@models/message'
import { KeySource, type ImportedKey } from '@models/manifest'
import { NoticeKind } from '@models/checks'
import { SshKeyAlgorithm, type AgentKey, type DiskKey } from '@models/keys'
import type { OnePasswordState } from '@models/onepassword'
import { useAppState } from '../AppState'
import { Icon, type IconName } from '../icons'
import { Card, Empty, Field, Formatted, Notice, Rows } from '../ui'

interface PendingDelete {
  id: number
  key: ImportedKey
  index: number
}

export const KeysView = (): ReactNode => {
  const intl = useIntl()
  const { manifest, agent, disk, onePassword, setManifest, refreshKeys, announce } = useAppState()

  const [error, setError] = useState<Msg>()
  const [pendingDeletes, setPendingDeletes] = useState<PendingDelete[]>([])
  const nextDeleteId = useRef(0)
  const deleteTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  if (!manifest) return <Empty>loading…</Empty>

  const onChange = setManifest
  const onRefresh = refreshKeys
  const onAnnounce = announce
  const imported = new Set(manifest.keys.map((key) => key.fingerprint ?? key.label))
  const available = agent.filter((key) => !imported.has(key.fingerprint))
  const usedBy = (label: string): string[] =>
    manifest.profiles.filter((profile) => profile.key === label).map((profile) => profile.id)

  const removeKey = (key: ImportedKey): void => {
    const index = manifest.keys.findIndex((other) => other.label === key.label)
    if (index === -1) return
    const id = nextDeleteId.current++
    onChange({ ...manifest, keys: manifest.keys.filter((other) => other.label !== key.label) })
    setPendingDeletes((current) => [...current, { id, key, index }])
    const timer = setTimeout(() => {
      setPendingDeletes((current) => current.filter((pending) => pending.id !== id))
    }, UNDO_WINDOW_MS)
    deleteTimers.current.set(id, timer)
    onAnnounce({ id: 'keys.removed.announce', values: { label: key.label } })
  }

  const undoDelete = (id: number): void => {
    const entry = pendingDeletes.find((pending) => pending.id === id)
    if (!entry) return
    const timer = deleteTimers.current.get(id)
    if (timer) clearTimeout(timer)
    deleteTimers.current.delete(id)
    setPendingDeletes((current) => current.filter((pending) => pending.id !== id))
    const keys = [...manifest.keys]
    keys.splice(Math.min(entry.index, keys.length), 0, entry.key)
    onChange({ ...manifest, keys })
    onAnnounce({ id: 'keys.restored.announce', values: { label: entry.key.label } })
  }

  const importKey = async (key: AgentKey): Promise<void> => {
    setError(undefined)
    try {
      const file = `id_${slug(key.comment)}.pub`
      const path = await writePublicKey(file, `${key.type} ${key.blob}`, key.comment)
      const entry: ImportedKey = {
        label: key.comment,
        source: KeySource.OnePassword,
        publicKeyFile: path,
        fingerprint: key.fingerprint
      }
      onChange({ ...manifest, keys: [...manifest.keys, entry] })
      onRefresh()
    } catch (problem) {
      setError(messageOf(problem))
    }
  }

  return (
    <>
      {error ? (
        <Notice kind="fail">
          <Formatted msg={error} />
        </Notice>
      ) : null}

      {pendingDeletes.map((entry) => (
        <Notice key={entry.id}>
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              <FormattedMessage
                id="keys.pendingDelete.notice"
                values={{ label: entry.key.label, mono: (chunks) => <span className="mono">{chunks}</span> }}
              />
            </span>
            <button className="btn sm" onClick={() => undoDelete(entry.id)}>
              <Icon name="refresh" size={14} />
              <FormattedMessage id="keys.pendingDelete.undo" />
            </button>
          </div>
        </Notice>
      ))}

      <Card
        title={intl.formatMessage({ id: 'keys.imported.title' })}
        icon="key"
        sub={intl.formatMessage({ id: 'keys.imported.sub' }, { count: manifest.keys.length })}
      >
        {manifest.keys.length === 0 ? (
          <p className="empty">
            <FormattedMessage id="keys.imported.empty" />
          </p>
        ) : (
          <Rows>
            {manifest.keys.map((key) => {
              const users = usedBy(key.label)
              return (
                <div className="row" key={key.label}>
                  <Icon name="key" size={17} className="accent" />
                  <div className="grow">
                    <div>{key.label}</div>
                    <div className="faint mono wrap">
                      {key.fingerprint ?? key.publicKeyFile}
                    </div>
                  </div>
                  <span className="chip">
                    <FormattedMessage
                      id={key.source === KeySource.OnePassword ? 'keys.row.source.onePassword' : 'keys.row.source.onDisk'}
                    />
                  </span>
                  {users.length > 0 ? (
                    <span className="chip key">{users.join(', ')}</span>
                  ) : (
                    <span className="chip none">
                      <FormattedMessage id="keys.row.unused" />
                    </span>
                  )}
                  <button
                    className="btn ghost danger sm"
                    disabled={users.length > 0}
                    title={
                      users.length > 0
                        ? intl.formatMessage({ id: 'keys.row.remove.usedBy' }, { users: users.join(', ') })
                        : intl.formatMessage({ id: 'keys.row.remove.title' })
                    }
                    onClick={() => removeKey(key)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              )
            })}
          </Rows>
        )}
      </Card>

      <DiskKeys disk={disk} />

      <Card
        title={intl.formatMessage({ id: 'keys.available.title' })}
        icon="download"
        sub={intl.formatMessage({ id: 'keys.available.sub' }, { count: available.length })}
        action={
          <button className="btn ghost sm" onClick={onRefresh}>
            <Icon name="refresh" size={15} />
            <FormattedMessage id="keys.action.refresh" />
          </button>
        }
      >
        {available.length === 0 ? (
          <p className="empty">
            <FormattedMessage id="keys.available.empty" />
          </p>
        ) : (
          <Rows>
            {available.map((key) => (
              <div className="row" key={key.fingerprint}>
                <Icon name="key" size={17} />
                <div className="grow">
                  <div>{key.comment}</div>
                  <div className="faint mono wrap">
                    {key.type} · {key.fingerprint}
                  </div>
                </div>
                <button className="btn sm" onClick={() => void importKey(key)}>
                  <Icon name="plus" size={15} />
                  <FormattedMessage id="keys.action.import" />
                </button>
              </div>
            ))}
          </Rows>
        )}
      </Card>

      <OnePassword state={onePassword} onCreated={onRefresh} />
    </>
  )
}

const Administrative = ({
  title,
  icon,
  sub,
  action,
  children
}: {
  title: string
  icon: IconName
  sub?: string
  action?: ReactNode
  children: ReactNode
}): ReactNode => {
  return (
    <section className="card">
      <details className="admin">
        <summary className="card-head">
          <Icon name={icon} size={16} />
          <h2>{title}</h2>
          {sub ? <span className="sub">{sub}</span> : null}
          {action ? (
            <span style={{ marginLeft: 'auto' }} onClick={(event) => event.stopPropagation()}>
              {action}
            </span>
          ) : null}
          <Icon name="down" size={14} className="chevron" />
        </summary>
        {children}
      </details>
    </section>
  )
}

const OnePassword = ({
  state,
  onCreated
}: {
  state: OnePasswordState | undefined
  onCreated: () => void
}): ReactNode => {
  const intl = useIntl()
  const [vaults, setVaults] = useState<string[]>()
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<Msg>()
  const [done, setDone] = useState<string>()
  const [title, setTitle] = useState('')
  const [vault, setVault] = useState('')
  const [type, setType] = useState<SshKeyAlgorithm>(SshKeyAlgorithm.Ed25519)

  if (state === undefined) return null

  if (!state.available) {
    return (
      <Notice>
        <strong>
          <FormattedMessage id="keys.onePassword.unavailable.title" />
        </strong>{' '}
        ({state.reason}). <Formatted msg={state.hint} />
        <div className="faint" style={{ marginTop: 3 }}>
          <FormattedMessage id="keys.onePassword.unavailable.description" />
        </div>
      </Notice>
    )
  }

  const guard = async (job: string, action: () => Promise<void>): Promise<void> => {
    setBusy(job)
    setError(undefined)
    try {
      await action()
    } catch (problem) {
      setError(messageOf(problem))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Administrative
      title={intl.formatMessage({ id: 'keys.onePassword.cardTitle' })}
      icon="lock"
      sub={state.account}
      action={
        <button
          className="btn ghost sm"
          disabled={busy !== undefined}
          onClick={() => void guard('vaults', async () => setVaults(await listVaults()))}
        >
          <FormattedMessage id={busy === 'vaults' ? 'keys.onePassword.waiting' : 'keys.onePassword.loadVaults'} />
        </button>
      }
    >
      <div className="card-body">
        <p className="faint" style={{ margin: '0 0 10px' }}>
          <FormattedMessage id="keys.onePassword.description" />
        </p>

        {error ? (
          <Notice kind="fail">
            <Formatted msg={error} />
          </Notice>
        ) : null}
        {done ? <Notice kind="ok">{done}</Notice> : null}

        <Field label={intl.formatMessage({ id: 'keys.onePassword.titleField.label' })}>
          <input
            value={title}
            placeholder={intl.formatMessage({ id: 'keys.onePassword.titleField.placeholder' })}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={intl.formatMessage({ id: 'keys.onePassword.vaultField.label' })}>
          {vaults ? (
            <select value={vault} onChange={(event) => setVault(event.target.value)}>
              <option value="">{intl.formatMessage({ id: 'keys.onePassword.vaultField.choose' })}</option>
              {vaults.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={vault}
              placeholder={intl.formatMessage({ id: 'keys.onePassword.vaultField.placeholder' })}
              onChange={(event) => setVault(event.target.value)}
            />
          )}
        </Field>
        <Field label={intl.formatMessage({ id: 'keys.onePassword.keyType.label' })}>
          <select
            value={type}
            onChange={(event) => setType(event.target.value as SshKeyAlgorithm)}
          >
            <option value="Ed25519">{intl.formatMessage({ id: 'keys.onePassword.keyType.ed25519' })}</option>
            <option value="RSA4096">{intl.formatMessage({ id: 'keys.onePassword.keyType.rsa4096' })}</option>
          </select>
        </Field>

        <button
          className="btn primary"
          style={{ marginTop: 10 }}
          disabled={busy !== undefined || title.trim() === '' || vault.trim() === ''}
          onClick={() =>
            void guard('create', async () => {
              const key = await createSshKey({ title: title.trim(), vault: vault.trim(), type })
              setDone(
                intl.formatMessage({ id: 'keys.onePassword.created' }, { title: key.title, vault: key.vault })
              )
              setTitle('')
              onCreated()
            })
          }
        >
          <FormattedMessage
            id={busy === 'create' ? 'keys.onePassword.waitingForApproval' : 'keys.onePassword.createButton'}
          />
        </button>
        {busy === undefined && (title.trim() === '' || vault.trim() === '') ? (
          <p className="faint" style={{ margin: '6px 0 0' }}>
            <FormattedMessage
              id={
                title.trim() === '' && vault.trim() === ''
                  ? 'keys.onePassword.needs.titleAndVault'
                  : title.trim() === ''
                    ? 'keys.onePassword.needs.title'
                    : 'keys.onePassword.needs.vault'
              }
            />
          </p>
        ) : null}
      </div>
    </Administrative>
  )
}

const DiskKeys = ({ disk }: { disk: DiskKey[] }): ReactNode => {
  const privates = disk.filter((key) => key.isPrivate)
  if (privates.length === 0) return null

  const tracked = privates.filter((key) => key.trackedInRepo)
  const kind = tracked.length > 0 ? NoticeKind.Fail : NoticeKind.Warn

  return (
    <Notice kind={kind}>
      <strong>
        <FormattedMessage
          id="keys.diskKeys.summary"
          values={{ count: privates.length, tracked: tracked.length }}
        />
      </strong>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {privates.map((key) => (
          <div className="inline" key={key.path} style={{ justifyContent: 'space-between' }}>
            <span className="mono wrap">{key.path}</span>
            {key.trackedInRepo ? (
              <span className="chip fail">
                <FormattedMessage id="keys.diskKeys.trackedChip" />
              </span>
            ) : null}
          </div>
        ))}
      </div>
      <p className="faint" style={{ margin: '10px 0 0' }}>
        <FormattedMessage id="keys.diskKeys.description" />
      </p>
    </Notice>
  )
}

const slug = (value: string): string => {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'key'
  )
}

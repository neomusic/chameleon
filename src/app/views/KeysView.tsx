import { useEffect, useRef, useState, type ReactNode } from 'react'
import { addVault, enabledVaults, readAgentToml, removeVault } from '@lib/agentToml'
import { io } from '@lib/io'
import { createSshKey, listVaults, writePublicKey } from '@lib/onepassword'
import { paths } from '@lib/paths'
import type { ImportedKey } from '@shared/manifest'
import type { AgentKey, DiskKey, OnePasswordState } from '@shared/types'
import { useAppState } from '../AppState'
import { Icon, type IconName } from '../icons'
import { Card, Empty, Field, Notice, Rows } from '../ui'

interface PendingDelete {
  id: number
  key: ImportedKey
  index: number
}

const UNDO_WINDOW_MS = 8000

export const KeysView = (): ReactNode => {
  const { manifest, agent, disk, onePassword, setManifest, refreshKeys, announce } = useAppState()

  const [error, setError] = useState<string>()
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
    onAnnounce(`Removed ${key.label}. Undo is available for a few seconds.`)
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
    onAnnounce(`Restored ${entry.key.label}.`)
  }

  const importKey = async (key: AgentKey): Promise<void> => {
    setError(undefined)
    try {
      const file = `id_${slug(key.comment)}.pub`
      const path = await writePublicKey(file, `${key.type} ${key.blob}`, key.comment)
      const entry: ImportedKey = {
        label: key.comment,
        source: '1password',
        publicKeyFile: path,
        fingerprint: key.fingerprint
      }
      onChange({ ...manifest, keys: [...manifest.keys, entry] })
      onRefresh()
    } catch (problem) {
      setError((problem as Error).message)
    }
  }

  return (
    <>
      {error ? <Notice kind="fail">{error}</Notice> : null}

      {pendingDeletes.map((entry) => (
        <Notice key={entry.id}>
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              Removed <span className="mono">{entry.key.label}</span>.
            </span>
            <button className="btn sm" onClick={() => undoDelete(entry.id)}>
              <Icon name="refresh" size={14} />
              Undo
            </button>
          </div>
        </Notice>
      ))}

      <Card title="Imported" icon="key" sub={`${manifest.keys.length} in use here`}>
        {manifest.keys.length === 0 ? (
          <p className="empty">Nothing imported yet — pick one below.</p>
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
                    {key.source === '1password' ? '1Password' : 'on disk'}
                  </span>
                  {users.length > 0 ? (
                    <span className="chip key">{users.join(', ')}</span>
                  ) : (
                    <span className="chip none">unused</span>
                  )}
                  <button
                    className="btn ghost danger sm"
                    disabled={users.length > 0}
                    title={users.length > 0 ? `used by ${users.join(', ')}` : 'remove'}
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
        title="Available in your agent"
        icon="download"
        sub={`${available.length} not imported`}
        action={
          <button className="btn ghost sm" onClick={onRefresh}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        }
      >
        {available.length === 0 ? (
          <p className="empty">Everything the agent offers is already imported.</p>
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
                  Import
                </button>
              </div>
            ))}
          </Rows>
        )}
      </Card>

      <OnePassword state={onePassword} onCreated={onRefresh} />
      <AgentVaults />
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
  const [vaults, setVaults] = useState<string[]>()
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const [done, setDone] = useState<string>()
  const [title, setTitle] = useState('')
  const [vault, setVault] = useState('')
  const [type, setType] = useState<'Ed25519' | 'RSA4096'>('Ed25519')

  if (state === undefined) return null

  if (!state.available) {
    return (
      <Notice>
        <strong>1Password CLI unavailable</strong> ({state.reason}). {state.hint}
        <div className="faint" style={{ marginTop: 3 }}>
          Importing keys still works: that reads the SSH agent and needs no sign-in.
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
      setError((problem as Error).message)
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Administrative
      title="Create a key in 1Password"
      icon="lock"
      sub={state.account}
      action={
        <button
          className="btn ghost sm"
          disabled={busy !== undefined}
          onClick={() => void guard('vaults', async () => setVaults(await listVaults()))}
        >
          {busy === 'vaults' ? 'Waiting…' : 'Load vaults'}
        </button>
      }
    >
      <div className="card-body">
        <p className="faint" style={{ margin: '0 0 10px' }}>
          The private half is generated inside 1Password and never touches this disk; only the
          public half is written to ~/.ssh. The first action raises a Touch ID prompt and then
          waits for you.
        </p>

        {error ? <Notice kind="fail">{error}</Notice> : null}
        {done ? <Notice kind="ok">{done}</Notice> : null}

        <Field label="Title">
          <input
            value={title}
            placeholder="GitHub signing key"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="Vault">
          {vaults ? (
            <select value={vault} onChange={(event) => setVault(event.target.value)}>
              <option value="">choose…</option>
              {vaults.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={vault}
              placeholder="Vault name"
              onChange={(event) => setVault(event.target.value)}
            />
          )}
        </Field>
        <Field label="Key type">
          <select
            value={type}
            onChange={(event) => setType(event.target.value as 'Ed25519' | 'RSA4096')}
          >
            <option value="Ed25519">Ed25519</option>
            <option value="RSA4096">RSA 4096</option>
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
                `Created “${key.title}” in ${key.vault}. Import it below, then register it on the account — GitHub keeps authentication and signing keys in separate lists.`
              )
              setTitle('')
              onCreated()
            })
          }
        >
          {busy === 'create' ? 'Waiting for approval…' : 'Create key'}
        </button>
        {busy === undefined && (title.trim() === '' || vault.trim() === '') ? (
          <p className="faint" style={{ margin: '6px 0 0' }}>
            {title.trim() === '' && vault.trim() === ''
              ? 'Needs a title and a vault before it can create a key.'
              : title.trim() === ''
                ? 'Needs a title before it can create a key.'
                : 'Needs a vault before it can create a key.'}
          </p>
        ) : null}
      </div>
    </Administrative>
  )
}

const AgentVaults = (): ReactNode => {
  const [content, setContent] = useState<string>()
  const [pending, setPending] = useState<{ next: string; label: string }>()
  const [error, setError] = useState<string>()
  const [added, setAdded] = useState('')

  useEffect(() => {
    void readAgentToml().then(setContent, (problem: unknown) =>
      setError((problem as Error).message)
    )
  }, [])

  if (content === undefined) return null
  const vaults = enabledVaults(content)

  return (
    <Card title="Vaults the agent serves" icon="shield" sub="~/.config/1Password/ssh/agent.toml">
      <div className="card-body">
        <div className="inline" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
          {vaults.length === 0 ? (
            <span className="faint">
              none listed — 1Password falls back to its default, usually Private only
            </span>
          ) : (
            vaults.map((name) => (
              <span className="chip" key={name}>
                {name}
                <button
                  className="btn ghost sm chip-x"
                  title="stop serving this vault"
                  aria-label={`stop serving ${name}`}
                  onClick={() => setPending({ next: removeVault(content, name), label: `remove “${name}”` })}
                >
                  <Icon name="x" size={13} />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="inline">
          <input
            value={added}
            placeholder="Vault name to enable"
            onChange={(event) => setAdded(event.target.value)}
          />
          <button
            className="btn sm"
            disabled={added.trim() === '' || vaults.includes(added.trim())}
            onClick={() => {
              setPending({ next: addVault(content, added.trim()), label: `enable “${added.trim()}”` })
              setAdded('')
            }}
          >
            Add
          </button>
        </div>

        {error ? <Notice kind="fail">{error}</Notice> : null}
      </div>

      {pending ? (
        <>
          <pre className="diff">{pending.next}</pre>
          <div className="card-body toolbar">
            <button
              className="btn primary"
              onClick={() =>
                void io()
                  .writeText(paths.agentToml, pending.next)
                  .then(
                    () => {
                      setContent(pending.next)
                      setPending(undefined)
                    },
                    (problem: unknown) => setError((problem as Error).message)
                  )
              }
            >
              Write agent.toml — {pending.label}
            </button>
            <button className="btn ghost" onClick={() => setPending(undefined)}>
              Cancel
            </button>
          </div>
        </>
      ) : null}
    </Card>
  )
}

const DiskKeys = ({ disk }: { disk: DiskKey[] }): ReactNode => {
  const privates = disk.filter((key) => key.isPrivate)
  if (privates.length === 0) return null

  const tracked = privates.filter((key) => key.trackedInRepo)
  const kind = tracked.length > 0 ? 'fail' : 'warn'

  return (
    <Notice kind={kind}>
      <strong>
        {privates.length} private key{privates.length === 1 ? '' : 's'} on disk, unencrypted
        {tracked.length > 0
          ? `, ${tracked.length} of them already tracked by git`
          : ''}
        .
      </strong>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {privates.map((key) => (
          <div className="inline" key={key.path} style={{ justifyContent: 'space-between' }}>
            <span className="mono wrap">{key.path}</span>
            {key.trackedInRepo ? <span className="chip fail">tracked by git</span> : null}
          </div>
        ))}
      </div>
      <p className="faint" style={{ margin: '10px 0 0' }}>
        Import them into 1Password and delete the files. Deleting a private key locally does not
        revoke it: if it is still registered on the server it stays a valid credential.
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

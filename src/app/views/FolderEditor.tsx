import { useState, type ReactNode } from 'react'
import type { Manifest, Profile } from '@shared/manifest'
import { Icon } from '../icons'
import { Field, Notice, Switch } from '../ui'

/**
 * Settings for one rule. A rule can cover several folders, so the folder list
 * lives here too: that is how two folders end up sharing one identity instead
 * of silently duplicating it.
 */
export function FolderEditor({
  draft,
  manifest,
  errors,
  onChange,
  onSave,
  onCancel
}: {
  draft: Profile
  manifest: Manifest
  errors: string[]
  onChange: (profile: Profile) => void
  onSave: () => void
  onCancel: () => void
}): ReactNode {
  const [advanced, setAdvanced] = useState(false)
  const set = <K extends keyof Profile>(key: K, value: Profile[K]): void =>
    onChange({ ...draft, [key]: value })

  return (
    <div className="card-body">
      <Field label="Folders" hint="recursive; a deeper folder can override this one">
        <FolderList folders={draft.folders} onChange={(folders) => set('folders', folders)} />
      </Field>

      <Field label="Name">
        <input value={draft.name} onChange={(event) => set('name', event.target.value)} />
      </Field>

      <Field label="Email" hint="must exist on the account, or commits are not attributed">
        <input
          value={draft.email}
          placeholder="you@example.com"
          onChange={(event) => set('email', event.target.value)}
        />
      </Field>

      <Field label="SSH key" hint="only the keys you imported appear here">
        <select
          value={draft.key ?? ''}
          onChange={(event) => {
            const label = event.target.value || null
            onChange({ ...draft, key: label, signing: label === null ? false : draft.signing })
          }}
        >
          <option value="">No key — nothing authenticates</option>
          {manifest.keys.map((key) => (
            <option key={key.label} value={key.label}>
              {key.label}
              {key.vault ? ` · ${key.vault}` : ''}
            </option>
          ))}
        </select>
        {manifest.keys.length === 0 ? (
          <span className="faint">Import a key from the Keys tab first.</span>
        ) : null}
      </Field>

      <Field label="Host" hint="github.com, gitlab.com, or your server">
        <input
          value={draft.host}
          placeholder="github.com"
          onChange={(event) => set('host', event.target.value)}
        />
      </Field>

      <Field label="Sign commits">
        <Switch
          checked={draft.signing}
          disabled={draft.key === null}
          onChange={(value) => set('signing', value)}
        >
          {draft.key === null ? 'needs a key' : 'sign commits and tags with this key'}
        </Switch>
      </Field>

      {advanced ? (
        <>
          <Field label="SSH alias" hint="the Host entry generated in ~/.ssh/config">
            <input value={draft.alias} onChange={(event) => set('alias', event.target.value)} />
          </Field>
          <Field label="Rule id" hint="names the generated ident-&lt;id&gt;.gitconfig">
            <input value={draft.id} onChange={(event) => set('id', event.target.value)} />
          </Field>
          <Field label="Rewrite remotes">
            <Switch
              checked={draft.rewriteRemotes}
              disabled={draft.host === ''}
              onChange={(value) => set('rewriteRemotes', value)}
            >
              point canonical URLs at the alias automatically
            </Switch>
          </Field>
        </>
      ) : null}

      {draft.email === '' ? (
        <Notice>
          With no email this rule does not make git refuse to commit — a broader rule still
          supplies one, so you get commits authored{' '}
          <span className="mono">{draft.name || 'Name'} &lt;&gt;</span>.
        </Notice>
      ) : null}

      {errors.length > 0 ? (
        <Notice kind="fail">
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {errors.map((error) => (
              <li key={error} className="mono">
                {error}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className="toolbar" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={onSave} disabled={errors.length > 0}>
          <Icon name="check" size={15} />
          Done
        </button>
        <button className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn ghost"
          style={{ marginLeft: 'auto' }}
          onClick={() => setAdvanced(!advanced)}
        >
          <Icon name="cog" size={15} />
          {advanced ? 'Hide advanced' : 'Advanced'}
        </button>
      </div>
    </div>
  )
}

function FolderList({
  folders,
  onChange
}: {
  folders: string[]
  onChange: (folders: string[]) => void
}): ReactNode {
  const [added, setAdded] = useState('')

  const append = (): void => {
    if (added.trim() === '') return
    onChange([...folders, added.trim()])
    setAdded('')
  }

  return (
    <>
      {folders.map((folder, index) => (
        <div className="inline" key={index}>
          <Icon name="folder" size={15} />
          <input
            value={folder}
            onChange={(event) => {
              const next = [...folders]
              next[index] = event.target.value
              onChange(next)
            }}
          />
          <button
            className="btn ghost danger sm"
            disabled={folders.length === 1}
            title={folders.length === 1 ? 'a rule needs at least one folder' : 'remove'}
            onClick={() => onChange(folders.filter((_unused, at) => at !== index))}
          >
            <Icon name="x" size={15} />
          </button>
        </div>
      ))}
      <div className="inline">
        <Icon name="plus" size={15} />
        <input
          value={added}
          placeholder="~/dev/client-name/"
          onChange={(event) => setAdded(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && append()}
        />
        <button className="btn sm" disabled={added.trim() === ''} onClick={append}>
          Add
        </button>
      </div>
    </>
  )
}

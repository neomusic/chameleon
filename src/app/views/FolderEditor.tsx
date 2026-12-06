import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { richTags } from '@i18n/rich'
import type { Manifest, Profile } from '@shared/manifest'
import type { Msg } from '@shared/message'
import { Icon } from '../icons'
import { Field, Formatted, Notice, Switch } from '../ui'

export const FolderEditor = ({
  draft,
  manifest,
  errors,
  onChange,
  onSave,
  onCancel
}: {
  draft: Profile
  manifest: Manifest
  errors: Msg[]
  onChange: (profile: Profile) => void
  onSave: () => void
  onCancel: () => void
}): ReactNode => {
  const intl = useIntl()
  const [advanced, setAdvanced] = useState(false)
  const set = <K extends keyof Profile>(key: K, value: Profile[K]): void =>
    onChange({ ...draft, [key]: value })

  return (
    <div className="card-body">
      <Field
        label={intl.formatMessage({ id: 'folderEditor.folders.label' })}
        hint={intl.formatMessage({ id: 'folderEditor.folders.hint' })}
      >
        <FolderList folders={draft.folders} onChange={(folders) => set('folders', folders)} />
      </Field>

      <Field label={intl.formatMessage({ id: 'folderEditor.name.label' })}>
        <input value={draft.name} onChange={(event) => set('name', event.target.value)} />
      </Field>

      <Field
        label={intl.formatMessage({ id: 'folderEditor.email.label' })}
        hint={intl.formatMessage({ id: 'folderEditor.email.hint' })}
      >
        <input
          value={draft.email}
          placeholder={intl.formatMessage({ id: 'folderEditor.email.placeholder' })}
          onChange={(event) => set('email', event.target.value)}
        />
      </Field>

      <Field
        label={intl.formatMessage({ id: 'folderEditor.key.label' })}
        hint={intl.formatMessage({ id: 'folderEditor.key.hint' })}
      >
        <select
          value={draft.key ?? ''}
          onChange={(event) => {
            const label = event.target.value || null
            onChange({ ...draft, key: label, signing: label === null ? false : draft.signing })
          }}
        >
          <option value="">{intl.formatMessage({ id: 'folderEditor.key.noneOption' })}</option>
          {manifest.keys.map((key) => (
            <option key={key.label} value={key.label}>
              {key.label}
              {key.vault ? ` · ${key.vault}` : ''}
            </option>
          ))}
        </select>
        {manifest.keys.length === 0 ? (
          <span className="faint">
            <FormattedMessage id="folderEditor.key.importFirst" />
          </span>
        ) : null}
      </Field>

      <Field
        label={intl.formatMessage({ id: 'folderEditor.host.label' })}
        hint={intl.formatMessage({ id: 'folderEditor.host.hint' })}
      >
        <input
          value={draft.host}
          placeholder={intl.formatMessage({ id: 'folderEditor.host.placeholder' })}
          onChange={(event) => set('host', event.target.value)}
        />
      </Field>

      <Field label={intl.formatMessage({ id: 'folderEditor.signing.label' })}>
        <Switch
          checked={draft.signing}
          disabled={draft.key === null}
          onChange={(value) => set('signing', value)}
        >
          <FormattedMessage
            id={draft.key === null ? 'folderEditor.signing.needsKey' : 'folderEditor.signing.description'}
          />
        </Switch>
      </Field>

      {advanced ? (
        <>
          <Field
            label={intl.formatMessage({ id: 'folderEditor.alias.label' })}
            hint={intl.formatMessage({ id: 'folderEditor.alias.hint' })}
          >
            <input value={draft.alias} onChange={(event) => set('alias', event.target.value)} />
          </Field>
          <Field
            label={intl.formatMessage({ id: 'folderEditor.ruleId.label' })}
            hint={intl.formatMessage({ id: 'folderEditor.ruleId.hint' })}
          >
            <input value={draft.id} onChange={(event) => set('id', event.target.value)} />
          </Field>
          <Field label={intl.formatMessage({ id: 'folderEditor.rewriteRemotes.label' })}>
            <Switch
              checked={draft.rewriteRemotes}
              disabled={draft.host === ''}
              onChange={(value) => set('rewriteRemotes', value)}
            >
              <FormattedMessage id="folderEditor.rewriteRemotes.description" />
            </Switch>
          </Field>
        </>
      ) : null}

      {draft.email === '' ? (
        <Notice>
          <FormattedMessage
            id="folderEditor.emptyEmail.notice"
            values={{
              name: draft.name || intl.formatMessage({ id: 'folderEditor.emptyEmail.defaultName' }),
              ...richTags
            }}
          />
        </Notice>
      ) : null}

      {errors.length > 0 ? (
        <Notice kind="fail">
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {errors.map((error, index) => (
              <li key={`${error.id}:${index}`} className="mono">
                <Formatted msg={error} />
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className="toolbar" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={onSave} disabled={errors.length > 0}>
          <Icon name="check" size={15} />
          <FormattedMessage id="folderEditor.action.done" />
        </button>
        <button className="btn ghost" onClick={onCancel}>
          <FormattedMessage id="folderEditor.action.cancel" />
        </button>
        <button
          className="btn ghost"
          style={{ marginLeft: 'auto' }}
          onClick={() => setAdvanced(!advanced)}
        >
          <Icon name="cog" size={15} />
          <FormattedMessage
            id={advanced ? 'folderEditor.action.hideAdvanced' : 'folderEditor.action.advanced'}
          />
        </button>
      </div>
    </div>
  )
}

const FolderList = ({
  folders,
  onChange
}: {
  folders: string[]
  onChange: (folders: string[]) => void
}): ReactNode => {
  const intl = useIntl()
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
            title={intl.formatMessage({
              id:
                folders.length === 1
                  ? 'folderEditor.folderList.onlyOneRemaining'
                  : 'folderEditor.folderList.remove'
            })}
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
          placeholder={intl.formatMessage({ id: 'folderEditor.folderList.placeholder' })}
          onChange={(event) => setAdded(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && append()}
        />
        <button className="btn sm" disabled={added.trim() === ''} onClick={append}>
          <FormattedMessage id="folderEditor.folderList.add" />
        </button>
      </div>
    </>
  )
}

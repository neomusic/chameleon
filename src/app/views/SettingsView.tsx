import { useEffect, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { useLocale } from '@i18n/provider'
import { addVault, enabledVaults, readAgentToml, removeVault } from '@lib/agentToml'
import { io } from '@lib/io'
import { paths } from '@lib/paths'
import { LOCALES } from '@config/locale'
import { HOME_FOLDER } from '@config/paths'
import { defaultProfile, normalizeFolder } from '@shared/manifest'
import type { Manifest, Profile } from '@models/manifest'
import { messageOf } from '@shared/message'
import type { Msg } from '@models/message'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Field, Formatted, Notice, Segmented } from '../ui'

export const SettingsView = (): ReactNode => {
  const { manifest, setManifest } = useAppState()
  if (!manifest) return <Empty>loading…</Empty>

  const fallback = defaultProfile(manifest)

  return (
    <>
      <Fallback manifest={manifest} fallback={fallback} onChange={setManifest} />
      <Language />
      <AgentVaults />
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
              <Formatted
                msg={{
                  id: 'folders.fallback.assigned',
                  values: { email: fallback.email || fallback.id }
                }}
              />
            ) : (
              <Formatted msg={{ id: 'folders.fallback.refused' }} />
            )}
          </span>
        </Field>
      </div>
    </Card>
  )
}

const Language = (): ReactNode => {
  const intl = useIntl()
  const { locale, setLocale } = useLocale()

  return (
    <Card
      title={intl.formatMessage({ id: 'settings.language.title' })}
      icon="globe"
      sub={intl.formatMessage({ id: 'settings.language.sub' })}
    >
      <div className="card-body">
        <Field label={intl.formatMessage({ id: 'settings.language.label' })}>
          <select
            aria-label={intl.formatMessage({ id: 'settings.language.label' })}
            value={locale}
            onChange={(event) => setLocale(event.target.value)}
          >
            {LOCALES.map((candidate) => (
              <option key={candidate.code} value={candidate.code}>
                {candidate.nativeName}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Card>
  )
}

const AgentVaults = (): ReactNode => {
  const intl = useIntl()
  const [content, setContent] = useState<string>()
  const [pending, setPending] = useState<{ next: string; label: string }>()
  const [error, setError] = useState<Msg>()
  const [added, setAdded] = useState('')

  useEffect(() => {
    void readAgentToml().then(setContent, (problem: unknown) => setError(messageOf(problem)))
  }, [])

  if (content === undefined) return null
  const vaults = enabledVaults(content)

  return (
    <Card
      title={intl.formatMessage({ id: 'keys.agentVaults.title' })}
      icon="shield"
      sub={intl.formatMessage({ id: 'keys.agentVaults.sub' })}
    >
      <div className="card-body">
        <div className="inline" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
          {vaults.length === 0 ? (
            <span className="faint">
              <Formatted msg={{ id: 'keys.agentVaults.none' }} />
            </span>
          ) : (
            vaults.map((name) => (
              <span className="chip" key={name}>
                {name}
                <button
                  className="btn ghost sm chip-x"
                  title={intl.formatMessage({ id: 'keys.agentVaults.stopServing.title' })}
                  aria-label={intl.formatMessage({ id: 'keys.agentVaults.stopServing.ariaLabel' }, { name })}
                  onClick={() =>
                    setPending({
                      next: removeVault(content, name),
                      label: intl.formatMessage({ id: 'keys.agentVaults.pending.remove' }, { name })
                    })
                  }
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
            placeholder={intl.formatMessage({ id: 'keys.agentVaults.addPlaceholder' })}
            onChange={(event) => setAdded(event.target.value)}
          />
          <button
            className="btn sm"
            disabled={added.trim() === '' || vaults.includes(added.trim())}
            onClick={() => {
              setPending({
                next: addVault(content, added.trim()),
                label: intl.formatMessage(
                  { id: 'keys.agentVaults.pending.enable' },
                  { name: added.trim() }
                )
              })
              setAdded('')
            }}
          >
            <Formatted msg={{ id: 'keys.agentVaults.add' }} />
          </button>
        </div>

        {error ? (
          <Notice kind="fail">
            <Formatted msg={error} />
          </Notice>
        ) : null}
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
                    (problem: unknown) => setError(messageOf(problem))
                  )
              }
            >
              {intl.formatMessage({ id: 'keys.agentVaults.writeButton' }, { label: pending.label })}
            </button>
            <button className="btn ghost" onClick={() => setPending(undefined)}>
              <Formatted msg={{ id: 'keys.agentVaults.cancel' }} />
            </button>
          </div>
        </>
      ) : null}
    </Card>
  )
}

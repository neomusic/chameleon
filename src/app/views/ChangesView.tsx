import { useState, type ReactNode } from 'react'
import type { ApplyOutcome, BackupIndex, GeneratePlan } from '@shared/types'
import { Icon } from '../icons'
import { Card, Diff, Empty, Notice, Rows, short, Switch, Toolbar } from '../ui'

export function ChangesView({
  plan,
  backups,
  outcome,
  error,
  applying,
  removeOrphans,
  onToggleOrphans,
  onApply,
  onRestore,
  onAnnounce
}: {
  plan: GeneratePlan | undefined
  backups: BackupIndex[]
  outcome: ApplyOutcome | undefined
  error: string | undefined
  applying: boolean
  removeOrphans: boolean
  onToggleOrphans: (value: boolean) => void
  onApply: () => void
  onRestore: (id: string) => void
  onAnnounce: (message: string) => void
}): ReactNode {
  const changed = plan?.files.filter((file) => file.changed) ?? []

  // Which backup, if any, is mid-confirmation. One click on a backup's
  // "Restore" only opens this; a second, separate click on the button that
  // appears below actually calls onRestore. One click rewriting the four
  // live files this app manages is exactly the kind of action that needs a
  // second look before it happens, unlike a rule or a key, which Undo can
  // cheaply reverse after the fact.
  const [pendingRestoreId, setPendingRestoreId] = useState<string>()

  const confirmRestore = (backup: BackupIndex): void => {
    setPendingRestoreId(backup.id)
    onAnnounce(
      `Confirm restoring the backup from ${new Date(backup.when).toLocaleString()}. This rewrites ${backup.entries.length} file(s). Restore to continue, or Cancel.`
    )
  }

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          disabled={applying || changed.length === 0 || (plan?.blockers.length ?? 0) > 0}
          onClick={onApply}
        >
          <Icon name="check" size={15} />
          {applying ? 'Writing…' : 'Apply'}
        </button>
      </Toolbar>

      {error ? <Notice kind="fail">{error}</Notice> : null}
      {outcome ? (
        <Notice kind="ok">
          Wrote {outcome.written.length} file(s)
          {outcome.removed.length > 0 ? `, removed ${outcome.removed.length}` : ''}. Backup{' '}
          <span className="mono">{outcome.backupId}</span>.
        </Notice>
      ) : null}
      {plan && plan.blockers.length > 0 ? (
        <Notice kind="fail">
          <strong>Blocked — nothing can be written.</strong>
          <ul style={{ margin: '5px 0 0', paddingLeft: 16 }}>
            {plan.blockers.map((blocker) => (
              <li key={blocker} className="mono">
                {blocker}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <Card title="Files" icon="pencil" sub={`${changed.length} of ${plan?.files.length ?? 0}`}>
        {plan === undefined ? (
          <Empty>Comparing your settings against what's on disk…</Empty>
        ) : changed.length === 0 ? (
          <Empty>Everything on disk already matches your settings.</Empty>
        ) : (
          plan.files
            .filter((file) => file.changed)
            .map((file) => (
              <details className="file" key={file.path}>
                <summary>
                  <Icon name="pencil" size={15} />
                  <span className="mono grow">{short(file.path)}</span>
                  {file.absorbed.length > 0 ? (
                    <span className="chip">absorbs {file.absorbed.length}</span>
                  ) : null}
                  <span className="chip">{file.confined ? 'between markers' : 'whole file'}</span>
                </summary>
                {file.absorbed.length > 0 ? (
                  <div className="card-body faint">
                    Hand-written blocks pulled into the managed region:{' '}
                    <span className="mono">{file.absorbed.join(', ')}</span>. Your comments stay
                    where they are.
                  </div>
                ) : null}
                <Diff text={file.diff} />
              </details>
            ))
        )}
      </Card>

      {plan && plan.orphans.length > 0 ? (
        <Card title="Leftover identity files" icon="trash" sub={`${plan.orphans.length}`}>
          <div className="card-body">
            <p className="faint" style={{ marginTop: 0 }}>
              No rule points at these any more. Harmless, since nothing includes them, but a stale
              one re-referenced by hand would quietly bring a rule back.
            </p>
            <div className="mono dim" style={{ marginBottom: 10 }}>
              {plan.orphans.join('\n')}
            </div>
            <Switch checked={removeOrphans} onChange={onToggleOrphans}>
              delete them when applying
            </Switch>
          </div>
        </Card>
      ) : null}

      {backups.length > 0 ? (
        <Card title="Backups" icon="history" sub="newest first">
          <Rows>
            {backups.map((backup) => {
              const confirming = pendingRestoreId === backup.id
              return (
                <div key={backup.id}>
                  <div className="row">
                    <Icon name="history" size={16} />
                    <div className="grow">
                      <div>
                        {new Date(backup.when).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}{' '}
                        · {backup.entries.length} file(s)
                      </div>
                      <div className="faint mono">{backup.id}</div>
                    </div>
                    <button
                      className="btn sm"
                      disabled={applying}
                      onClick={() => confirmRestore(backup)}
                    >
                      <Icon name="refresh" size={15} />
                      Restore
                    </button>
                  </div>

                  {confirming ? (
                    <div className="card-body">
                      <p className="faint" style={{ marginTop: 0 }}>
                        Rewrites these files with what this backup captured, in place of what's
                        there now:
                      </p>
                      <div className="mono dim" style={{ marginBottom: 10 }}>
                        {backup.entries
                          .map(
                            (entry) =>
                              short(entry.path) +
                              (entry.existed ? '' : ' (did not exist — will be deleted again)')
                          )
                          .join('\n')}
                      </div>
                      <div className="toolbar">
                        <button
                          className="btn primary"
                          disabled={applying}
                          onClick={() => {
                            setPendingRestoreId(undefined)
                            onRestore(backup.id)
                          }}
                        >
                          <Icon name="check" size={15} />
                          Restore — overwrite {backup.entries.length} file(s)
                        </button>
                        <button
                          className="btn ghost"
                          onClick={() => setPendingRestoreId(undefined)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </Rows>
        </Card>
      ) : null}
    </>
  )
}

import { type ReactNode } from 'react'
import type { ApplyOutcome, BackupIndex, GeneratePlan } from '@shared/types'
import { Icon } from '../icons'
import { Card, Diff, Empty, Notice, Page, Rows, short, Switch } from '../ui'

export function ChangesView({
  plan,
  backups,
  outcome,
  error,
  applying,
  removeOrphans,
  onToggleOrphans,
  onApply,
  onRestore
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
}): ReactNode {
  const changed = plan?.files.filter((file) => file.changed) ?? []

  return (
    <Page
      title="Changes"
      lede="What writing your settings back would do. Files you share with the app are only touched between their markers; the rest is left exactly as you wrote it."
      action={
        <button
          className="btn accent"
          disabled={applying || changed.length === 0 || (plan?.blockers.length ?? 0) > 0}
          onClick={onApply}
        >
          <Icon name="check" size={15} />
          {applying ? 'Writing…' : 'Apply'}
        </button>
      }
    >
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
          <Empty>computing…</Empty>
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
            {backups.map((backup) => (
              <div className="row" key={backup.id}>
                <Icon name="history" size={16} />
                <div className="grow">
                  <div className="mono">{backup.id}</div>
                  <div className="faint">
                    {new Date(backup.when).toLocaleString()} · {backup.entries.length} file(s)
                  </div>
                </div>
                <button className="btn sm" disabled={applying} onClick={() => onRestore(backup.id)}>
                  <Icon name="refresh" size={15} />
                  Restore
                </button>
              </div>
            ))}
          </Rows>
        </Card>
      ) : null}
    </Page>
  )
}

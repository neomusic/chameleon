import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { richTags } from '@i18n/rich'
import type { BackupIndex, FilePlan, GeneratePlan } from '@models/apply'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Diff, Empty, Formatted, Notice, Rows, short, Switch, Toolbar } from '../ui'

const stripDiffHeader = (diff: string): string => {
  return diff.replace(/^Index: [^\n]*\n=+\n/, '')
}

export const ChangesView = (): ReactNode => {
  const intl = useIntl()
  const {
    plan,
    backups,
    outcome,
    applyError: error,
    busy,
    removeOrphans,
    setRemoveOrphans: onToggleOrphans,
    apply: onApply,
    restore: onRestore,
    announce: onAnnounce
  } = useAppState()
  const applying = busy['apply'] ?? false
  const changed = plan?.files.filter((file) => file.changed) ?? []

  const [openFiles, setOpenFiles] = useState<Set<string>>(new Set())
  const [pendingRestoreId, setPendingRestoreId] = useState<string>()

  const confirmRestore = (backup: BackupIndex): void => {
    setPendingRestoreId(backup.id)
    onAnnounce({
      id: 'changes.restore.confirmAnnounce',
      values: {
        when: intl.formatDate(new Date(backup.when), { dateStyle: 'medium', timeStyle: 'short' }),
        count: backup.entries.length
      }
    })
  }

  const summary = (plan: GeneratePlan, changed: FilePlan[]) => {
    const confined = changed.filter((file) => file.confined).length
    const whole = changed.length - confined
    const parts = confined > 0 && whole > 0 ? 'both' : confined > 0 ? 'confinedOnly' : whole > 0 ? 'wholeOnly' : 'none'
    return {
      count: changed.length,
      parts,
      confinedCount: confined,
      wholeCount: whole,
      orphans: plan.orphans.length
    }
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
          <FormattedMessage id={applying ? 'changes.action.writing' : 'changes.action.apply'} />
        </button>
      </Toolbar>

      {error ? (
        <Notice kind="fail">
          <Formatted msg={error} />
        </Notice>
      ) : null}
      {outcome ? (
        <Notice kind="ok">
          <FormattedMessage
            id="changes.outcome.wrote"
            values={{
              written: outcome.written.length,
              removed: outcome.removed.length,
              backupId: outcome.backupId,
              ...richTags
            }}
          />
        </Notice>
      ) : null}
      {plan && plan.blockers.length > 0 ? (
        <Notice kind="fail">
          <strong>
            <FormattedMessage id="changes.blocked.title" />
          </strong>
          <ul style={{ margin: '5px 0 0', paddingLeft: 16 }}>
            {plan.blockers.map((blocker, index) => (
              <li key={`${blocker.id}:${index}`} className="mono">
                <Formatted msg={blocker} />
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <Card
        title={intl.formatMessage({ id: 'changes.files.title' })}
        icon="pencil"
        sub={intl.formatMessage(
          { id: 'changes.files.sub' },
          { changed: changed.length, total: plan?.files.length ?? 0 }
        )}
        action={
          changed.length > 1 ? (
            <div className="toolbar">
              <button
                className="btn ghost sm"
                onClick={() => setOpenFiles(new Set(changed.map((file) => file.path)))}
              >
                <FormattedMessage id="changes.files.expandAll" />
              </button>
              <button className="btn ghost sm" onClick={() => setOpenFiles(new Set())}>
                <FormattedMessage id="changes.files.collapseAll" />
              </button>
            </div>
          ) : null
        }
      >
        {plan === undefined ? (
          <Empty>
            <FormattedMessage id="changes.empty.comparing" />
          </Empty>
        ) : changed.length === 0 ? (
          <Empty>
            <FormattedMessage id="changes.empty.matches" />
          </Empty>
        ) : (
          <>
            <div className="card-body">
              <p className="dim" style={{ margin: 0 }}>
                <FormattedMessage id="changes.summary" values={summary(plan, changed)} />
              </p>
            </div>
            {changed.map((file) => (
              <details
                className="file"
                key={file.path}
                open={openFiles.has(file.path)}
                onToggle={(event) => {
                  const isOpen = event.currentTarget.open
                  setOpenFiles((current) => {
                    const next = new Set(current)
                    if (isOpen) next.add(file.path)
                    else next.delete(file.path)
                    return next
                  })
                }}
              >
                <summary>
                  <Icon name="pencil" size={15} />
                  <span className="mono grow">{short(file.path)}</span>
                  {file.absorbed.length > 0 ? (
                    <span className="chip">
                      <FormattedMessage
                        id="changes.file.absorbsChip"
                        values={{ count: file.absorbed.length }}
                      />
                    </span>
                  ) : null}
                  <span className="chip">
                    <FormattedMessage
                      id={file.confined ? 'changes.file.confinedChip' : 'changes.file.wholeChip'}
                    />
                  </span>
                </summary>
                {file.absorbed.length > 0 ? (
                  <div className="card-body faint">
                    <FormattedMessage
                      id="changes.file.absorbedNote"
                      values={{ list: file.absorbed.join(', '), ...richTags }}
                    />
                  </div>
                ) : null}
                <Diff text={stripDiffHeader(file.diff)} />
              </details>
            ))}
          </>
        )}
      </Card>

      {plan && plan.orphans.length > 0 ? (
        <Card
          title={intl.formatMessage({ id: 'changes.orphans.title' })}
          icon="trash"
          sub={`${plan.orphans.length}`}
        >
          <div className="card-body">
            <p className="faint" style={{ marginTop: 0 }}>
              <FormattedMessage id="changes.orphans.description" />
            </p>
            <div className="mono dim" style={{ marginBottom: 10 }}>
              {plan.orphans.join('\n')}
            </div>
            <Switch checked={removeOrphans} onChange={onToggleOrphans}>
              <FormattedMessage id="changes.orphans.switch" />
            </Switch>
          </div>
        </Card>
      ) : null}

      {backups.length > 0 ? (
        <Card
          title={intl.formatMessage({ id: 'changes.backups.title' })}
          icon="history"
          sub={intl.formatMessage({ id: 'changes.backups.sub' })}
        >
          <Rows>
            {backups.map((backup) => {
              const confirming = pendingRestoreId === backup.id
              return (
                <div key={backup.id}>
                  <div className="row">
                    <Icon name="history" size={16} />
                    <div className="grow">
                      <div>
                        {intl.formatDate(new Date(backup.when), {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}{' '}
                        ·{' '}
                        <FormattedMessage
                          id="changes.backups.row.fileCount"
                          values={{ count: backup.entries.length }}
                        />
                      </div>
                      <div className="faint mono">{backup.id}</div>
                    </div>
                    <button
                      className="btn sm"
                      disabled={applying}
                      onClick={() => confirmRestore(backup)}
                    >
                      <Icon name="refresh" size={15} />
                      <FormattedMessage id="changes.backups.restore" />
                    </button>
                  </div>

                  {confirming ? (
                    <div className="card-body">
                      <p className="faint" style={{ marginTop: 0 }}>
                        <FormattedMessage id="changes.backups.confirm.description" />
                      </p>
                      <div className="mono dim" style={{ marginBottom: 10 }}>
                        {backup.entries
                          .map(
                            (entry) =>
                              short(entry.path) +
                              (entry.existed
                                ? ''
                                : intl.formatMessage({
                                    id: 'changes.backups.confirm.entry.deletedAgain'
                                  }))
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
                          <FormattedMessage
                            id="changes.backups.confirm.restoreButton"
                            values={{ count: backup.entries.length }}
                          />
                        </button>
                        <button
                          className="btn ghost"
                          onClick={() => setPendingRestoreId(undefined)}
                        >
                          <FormattedMessage id="changes.backups.confirm.cancel" />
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

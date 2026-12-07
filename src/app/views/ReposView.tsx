import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { alignRepos } from '@lib/cli'
import { messageOf } from '@shared/message'
import type { Msg } from '@models/message'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Formatted, Notice, Rows, short, Switch, Toolbar } from '../ui'

export const ReposView = (): ReactNode => {
  const intl = useIntl()
  const { scan, scanError: error, runScan: onRescan, busy: appBusy } = useAppState()
  const busy = appBusy['scan'] ?? false
  const [locals, setLocals] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<Msg>()
  const [outcome, setOutcome] = useState<string>()

  const align = async (): Promise<void> => {
    setApplying(true)
    setApplyError(undefined)
    setOutcome(undefined)
    try {
      setOutcome(await alignRepos({ locals }))
      onRescan()
    } catch (problem) {
      setApplyError(messageOf(problem))
    } finally {
      setApplying(false)
    }
  }

  const count = scan?.rows.length

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          disabled={busy || applying || !count}
          onClick={() => void align()}
        >
          <Icon name="check" size={15} />
          {applying ? (
            <FormattedMessage id="repos.action.aligning" />
          ) : count === undefined ? (
            <FormattedMessage id="repos.action.align" />
          ) : (
            <FormattedMessage id="repos.action.alignCount" values={{ count }} />
          )}
        </button>
        <button className="btn" onClick={onRescan} disabled={busy}>
          <Icon name="refresh" size={15} />
          <FormattedMessage id={busy ? 'repos.action.scanning' : 'repos.action.rescan'} />
        </button>
      </Toolbar>

      {error ? (
        <Notice kind="fail">
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              <Formatted msg={error} />
            </span>
            <button className="btn sm" onClick={onRescan} disabled={busy}>
              <Icon name="refresh" size={15} />
              <FormattedMessage id={busy ? 'repos.action.scanning' : 'repos.action.tryAgain'} />
            </button>
          </div>
        </Notice>
      ) : null}
      {applyError ? (
        <Notice kind="fail">
          <Formatted msg={applyError} />
        </Notice>
      ) : null}
      {outcome ? (
        <Notice kind="ok">
          <div
            className="mono wrap"
            style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflowY: 'auto' }}
          >
            {outcome}
          </div>
          <div className="faint" style={{ marginTop: 4 }}>
            <FormattedMessage id="repos.outcome.backedUp" />
          </div>
        </Notice>
      ) : null}

      {scan === undefined ? (
        <Card>
          <Empty>
            <FormattedMessage id={busy ? 'repos.empty.scanning' : 'repos.empty.idle'} />
          </Empty>
        </Card>
      ) : (
        <>
          <Card
            title={intl.formatMessage({ id: 'repos.toAlign.title' })}
            icon="branch"
            sub={intl.formatMessage(
              { id: 'repos.toAlign.sub' },
              { toUpdate: scan.rows.length, aligned: scan.alignedCount, skipped: scan.skippedCount }
            )}
          >
            {scan.rows.length === 0 ? (
              <Empty>
                <FormattedMessage id="repos.toAlign.allAligned" />
              </Empty>
            ) : (
              <>
                <Rows>
                  {scan.rows.map((row) => (
                    <div className="row top" key={row.path}>
                      <Icon name="branch" size={16} />
                      <div className="grow">
                        <div className="mono wrap">{short(row.path)}</div>
                        {row.changes.map((change, index) => {
                          const willWrite = change.writable || locals
                          return (
                            <div key={index} style={{ marginTop: 3 }}>
                              <div
                                className={willWrite ? 'mono wrap' : 'mono wrap faint'}
                                style={willWrite ? { color: 'var(--fail)' } : undefined}
                              >
                                − {change.from}
                              </div>
                              <div
                                className={willWrite ? 'mono wrap' : 'mono wrap faint'}
                                style={willWrite ? { color: 'var(--ok)' } : undefined}
                              >
                                + {change.to}
                              </div>
                              <span className="chip">{change.tag}</span>
                              {willWrite ? null : (
                                <span className="chip none">
                                  <FormattedMessage id="repos.toAlign.notWritten" />
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      <span className="chip key">{row.identityId ?? '?'}</span>
                    </div>
                  ))}
                </Rows>
                <div className="card-body">
                  <Switch checked={locals} onChange={setLocals}>
                    <FormattedMessage id="repos.toAlign.localConfigSwitch" />
                  </Switch>
                </div>
              </>
            )}
          </Card>

          {scan.stranded.length > 0 ? (
            <Card
              title={intl.formatMessage({ id: 'repos.stranded.title' })}
              icon="alert"
              sub={intl.formatMessage({ id: 'repos.stranded.sub' })}
            >
              <Rows>
                {scan.stranded.map((stranded) => (
                  <div className="row" key={`${stranded.repo}:${stranded.remote}`}>
                    <Icon name="alert" size={16} />
                    <div className="grow">
                      <div className="mono wrap">{short(stranded.repo)}</div>
                      <div className="faint mono wrap">{stranded.url}</div>
                    </div>
                    <span className="chip">{stranded.host}</span>
                  </div>
                ))}
              </Rows>
              <div className="card-body faint">
                <FormattedMessage id="repos.stranded.description" />
              </div>
            </Card>
          ) : null}

          {scan.withoutRule.length > 0 ? (
            <Card
              title={intl.formatMessage({ id: 'repos.withoutRule.title' })}
              icon="warn"
              sub={intl.formatMessage({ id: 'repos.withoutRule.sub' })}
            >
              <Rows>
                {scan.withoutRule.map((path) => (
                  <div className="row" key={path}>
                    <Icon name="warn" size={16} />
                    <span className="grow mono wrap">{short(path)}</span>
                  </div>
                ))}
              </Rows>
            </Card>
          ) : null}
        </>
      )}
    </>
  )
}

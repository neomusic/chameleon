import { useState, type ReactNode } from 'react'
import { alignRepos } from '@lib/cli'
import type { RepoScan } from '@shared/types'
import { Icon } from '../icons'
import { Card, Empty, Notice, Rows, short, Switch, Toolbar } from '../ui'

export function ReposView({
  scan,
  error,
  onRescan,
  busy
}: {
  scan: RepoScan | undefined
  error: string | undefined
  onRescan: () => void
  busy: boolean
}): ReactNode {
  // Whether to pass --locals to the CLI. Off by default: writing into a
  // repo's local .git/config is a second, separate kind of write (it is
  // what makes GUI clients that ignore includeIf see the right identity),
  // and defaulting it on would mean the quieter --apply never gets tried.
  const [locals, setLocals] = useState(false)

  // The apply state lives here rather than in App.tsx: this screen is the
  // only consumer of it, and ChangesView's apply flow next door shows the
  // same shape of state owned by its own view rather than threaded through
  // props for a single caller.
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<string>()
  const [outcome, setOutcome] = useState<string>()

  const align = async (): Promise<void> => {
    setApplying(true)
    setApplyError(undefined)
    setOutcome(undefined)
    try {
      setOutcome(await alignRepos({ locals }))
      // The CLI just rewrote remotes (and maybe local configs) on disk; the
      // scan in memory now describes a world that no longer exists. Rescan
      // so "To align" reflects what's actually true rather than stale rows.
      onRescan()
    } catch (problem) {
      setApplyError((problem as Error).message)
    } finally {
      setApplying(false)
    }
  }

  const count = scan?.rows.length
  const alignLabel =
    count === undefined ? 'Align' : `Align ${count} ${count === 1 ? 'repository' : 'repositories'}`

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          disabled={busy || applying || !count}
          onClick={() => void align()}
        >
          <Icon name="check" size={15} />
          {applying ? 'Aligning…' : alignLabel}
        </button>
        <button className="btn" onClick={onRescan} disabled={busy}>
          <Icon name="refresh" size={15} />
          {busy ? 'Scanning…' : 'Rescan'}
        </button>
      </Toolbar>

      {error ? (
        <Notice kind="fail">
          {/* The likely cause is that the git-identity CLI isn't installed —
              the message above already names the path — but the only way
              to try again was finding the toolbar's Rescan button. Putting
              a retry right next to the failure it explains saves that hunt. */}
          <div className="inline" style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>{error}</span>
            <button className="btn sm" onClick={onRescan} disabled={busy}>
              <Icon name="refresh" size={15} />
              {busy ? 'Scanning…' : 'Try again'}
            </button>
          </div>
        </Notice>
      ) : null}
      {applyError ? <Notice kind="fail">{applyError}</Notice> : null}
      {outcome ? (
        <Notice kind="ok">
          {/* One line per repository it touched, so a big alignment run would
              otherwise push the backup note and the refreshed list off the
              screen. Capped and scrolled instead. */}
          <div
            className="mono wrap"
            style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflowY: 'auto' }}
          >
            {outcome}
          </div>
          <div className="faint" style={{ marginTop: 4 }}>
            Original remotes were backed up to ~/.config/git/ before anything was rewritten.
          </div>
        </Notice>
      ) : null}

      {scan === undefined ? (
        <Card>
          <Empty>
            {busy
              ? 'Walking the home directory, repository by repository…'
              : "Click Rescan to walk every repository under your home directory, match it to a rule, and see what git-identity would change, then Align to have the CLI write it. Both are performed by the git-identity CLI, which this app calls — make sure it's installed first."}
          </Empty>
        </Card>
      ) : (
        <>
          <Card
            title="To align"
            icon="branch"
            sub={`${scan.rows.length} to update · ${scan.alignedCount} already fine · ${scan.skippedCount} on git-identity's skip list`}
          >
            {scan.rows.length === 0 ? (
              <Empty>Everything already points at the right alias.</Empty>
            ) : (
              <>
                <Rows>
                  {scan.rows.map((row) => (
                    <div className="row top" key={row.path}>
                      <Icon name="branch" size={16} />
                      <div className="grow">
                        <div className="mono wrap">{short(row.path)}</div>
                        {row.changes.map((change, index) => {
                          // A change reported with writable: false is the
                          // "local override" case: git-identity will only
                          // write it when --locals is passed. Without that,
                          // showing it identically to a remote rewrite that
                          // is actually about to happen would be a lie by
                          // omission, so it loses its colour and gains a
                          // chip saying so until the switch below is on.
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
                              {willWrite ? null : <span className="chip none">not written</span>}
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
                    also write into each repo's local config, for GUI clients that ignore
                    includeIf
                  </Switch>
                </div>
              </>
            )}
          </Card>

          {scan.stranded.length > 0 ? (
            <Card
              title="Cannot authenticate"
              icon="alert"
              sub="canonical URL on a locked host, with no alias for that folder"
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
                Give that account its own folder rule, or point the remote at an existing alias.
                Leaving it is a choice too: it fails loudly instead of using a key that happens to
                work.
              </div>
            </Card>
          ) : null}

          {scan.withoutRule.length > 0 ? (
            <Card title="No rule" icon="warn" sub="git refuses to commit here">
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

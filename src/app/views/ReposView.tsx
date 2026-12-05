import type { ReactNode } from 'react'
import type { RepoScan } from '@shared/types'
import { Icon } from '../icons'
import { Card, Empty, Notice, Rows, short, Toolbar } from '../ui'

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
  return (
    <>
      <Toolbar>
        <button className="btn" onClick={onRescan} disabled={busy}>
          <Icon name="refresh" size={15} />
          {busy ? 'Scanning…' : 'Rescan'}
        </button>
      </Toolbar>

      {error ? <Notice kind="fail">{error}</Notice> : null}

      {scan === undefined ? (
        <Card>
          <Empty>
            {busy
              ? 'Walking the home directory, repository by repository…'
              : "Click Rescan to walk every repository under your home directory, match it to a rule, and see what git-identity would change. Scanning is performed by the git-identity CLI, which this app calls — make sure it's installed first."}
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
              <Rows>
                {scan.rows.map((row) => (
                  <div className="row top" key={row.path}>
                    <Icon name="branch" size={16} />
                    <div className="grow">
                      <div className="mono wrap">{short(row.path)}</div>
                      {row.changes.map((change, index) => (
                        <div key={index} style={{ marginTop: 3 }}>
                          <div className="mono wrap" style={{ color: 'var(--fail)' }}>
                            − {change.from}
                          </div>
                          <div className="mono wrap" style={{ color: 'var(--ok)' }}>
                            + {change.to}
                          </div>
                          <span className="chip">{change.tag}</span>
                        </div>
                      ))}
                    </div>
                    <span className="chip key">{row.identityId ?? '?'}</span>
                  </div>
                ))}
              </Rows>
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

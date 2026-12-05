import type { ReactNode } from 'react'
import type { Check, CheckStatus } from '@shared/types'
import { Icon } from '../icons'
import { Card, Empty, Rows, Status, Toolbar } from '../ui'

const GROUPS: { status: CheckStatus; title: string; sub: string }[] = [
  { status: 'fail', title: 'Failing', sub: 'wrong right now' },
  { status: 'warn', title: 'Worth knowing', sub: 'deliberate choices worth re-reading' },
  { status: 'ok', title: 'Passing', sub: '' },
  { status: 'skip', title: 'Inconclusive', sub: 'usually a flaky network' }
]

export function DoctorView({
  checks,
  onRun,
  busy
}: {
  checks: Check[]
  onRun: () => void
  busy: boolean
}): ReactNode {
  return (
    <>
      <Toolbar>
        <button className="btn" onClick={onRun} disabled={busy}>
          <Icon name="refresh" size={15} />
          {busy ? 'Running…' : 'Run checks'}
        </button>
      </Toolbar>

      {checks.length === 0 ? (
        <Card>
          <Empty>{busy ? 'running…' : 'not run yet'}</Empty>
        </Card>
      ) : (
        GROUPS.map((group) => {
          const rows = checks.filter((check) => check.status === group.status)
          if (rows.length === 0) return null
          return (
            <Card
              key={group.status}
              title={group.title}
              sub={group.sub || `${rows.length}`}
              icon="shield"
            >
              <Rows>
                {rows.map((check) => (
                  <div className="row top" key={check.id}>
                    <Status status={check.status} label="" />
                    <div className="grow">
                      <div>
                        {check.profileId ? (
                          <span className="faint mono">{check.profileId} · </span>
                        ) : null}
                        {check.title}
                      </div>
                      <div className="dim wrap">{check.detail}</div>
                      {check.fix ? <div className="faint wrap">→ {check.fix}</div> : null}
                    </div>
                  </div>
                ))}
              </Rows>
            </Card>
          )
        })
      )}
    </>
  )
}

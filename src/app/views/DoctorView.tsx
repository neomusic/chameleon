import type { ReactNode } from 'react'
import type { CheckStatus } from '@shared/types'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Rows, Status, Toolbar } from '../ui'

const GROUPS: { status: CheckStatus; title: string; sub: string }[] = [
  { status: 'fail', title: 'Failing', sub: 'wrong right now' },
  { status: 'warn', title: 'Worth knowing', sub: 'deliberate choices worth re-reading' },
  { status: 'ok', title: 'Passing', sub: 'already correct' },
  { status: 'skip', title: 'Inconclusive', sub: 'usually a flaky network' }
]

export function DoctorView(): ReactNode {
  const { checks, runDoctor: onRun, checksBusy: busy } = useAppState()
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
          <Empty>
            {busy
              ? 'Running every check against your configuration…'
              : "Click Run checks to test your configuration against what's actually true on disk, in the agent, and on the server — and see what's wrong, what's worth a second look, and what's already correct."}
          </Empty>
        </Card>
      ) : (
        GROUPS.map((group) => {
          const rows = checks.filter((check) => check.status === group.status)
          if (rows.length === 0) return null
          return (
            <Card
              key={group.status}
              title={group.title}
              sub={`${rows.length} · ${group.sub}`}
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

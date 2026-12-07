import type { ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { DOCTOR_GROUPS } from '@config/doctor'
import { useAppState } from '../AppState'
import { Icon } from '../icons'
import { Card, Empty, Formatted, Rows, Status, Toolbar } from '../ui'

export const DoctorView = (): ReactNode => {
  const intl = useIntl()
  const { checks, runDoctor: onRun, checksBusy: busy } = useAppState()
  return (
    <>
      <Toolbar>
        <button className="btn" onClick={onRun} disabled={busy}>
          <Icon name="refresh" size={15} />
          <FormattedMessage id={busy ? 'doctor.action.running' : 'doctor.action.run'} />
        </button>
      </Toolbar>

      {checks.length === 0 ? (
        <Card>
          <Empty>
            <FormattedMessage id={busy ? 'doctor.empty.running' : 'doctor.empty.idle'} />
          </Empty>
        </Card>
      ) : (
        DOCTOR_GROUPS.map((group) => {
          const rows = checks.filter((check) => check.status === group.status)
          if (rows.length === 0) return null
          return (
            <Card
              key={group.status}
              title={intl.formatMessage({ id: group.titleId })}
              sub={intl.formatMessage(
                { id: 'doctor.group.sub' },
                { count: rows.length, sub: intl.formatMessage({ id: group.subId }) }
              )}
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
                        <Formatted msg={check.title} />
                      </div>
                      <div className="dim wrap">
                        <Formatted msg={check.detail} />
                      </div>
                      {check.fix ? (
                        <div className="faint wrap">
                          → <Formatted msg={check.fix} />
                        </div>
                      ) : null}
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

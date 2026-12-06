import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIntl } from 'react-intl'
import { formatMsg, type Msg } from '@shared/message'
import type { CheckStatus } from '@shared/types'
import { Icon, type IconName } from './icons'

export const Formatted = ({ msg }: { msg: Msg }): ReactNode => {
  return formatMsg(useIntl(), msg)
}

export const short = (path: string): string => {
  return path.replace(/^\/Users\/[^/]+/, '~')
}

export const ToolbarSlot = createContext<HTMLElement | null>(null)

export const Toolbar = ({ children }: { children: ReactNode }): ReactNode => {
  const slot = useContext(ToolbarSlot)
  return slot ? createPortal(children, slot) : null
}

export const Card = ({
  title,
  sub,
  icon,
  action,
  children,
  flat
}: {
  title?: string
  sub?: string
  icon?: IconName
  action?: ReactNode
  children?: ReactNode
  flat?: boolean
}): ReactNode => {
  return (
    <section className={flat ? 'card flat' : 'card'}>
      {title ? (
        <header className="card-head">
          {icon ? <Icon name={icon} size={16} /> : null}
          <h2>{title}</h2>
          {sub ? <span className="sub">{sub}</span> : null}
          {action ? <span style={{ marginLeft: 'auto' }}>{action}</span> : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}

export const Rows = ({ children }: { children: ReactNode }): ReactNode => {
  return <div className="rows">{children}</div>
}

export const Empty = ({ children }: { children: ReactNode }): ReactNode => {
  return <p className="empty">{children}</p>
}

const STATUS_ICON: Record<CheckStatus, IconName> = {
  ok: 'check',
  warn: 'warn',
  fail: 'alert',
  skip: 'info'
}

const STATUS_MESSAGE_ID = {
  ok: 'status.ok',
  warn: 'status.warn',
  fail: 'status.fail',
  skip: 'status.skip'
} as const

export const Status = ({ status, label }: { status: CheckStatus; label?: string }): ReactNode => {
  const intl = useIntl()
  const word = intl.formatMessage({ id: STATUS_MESSAGE_ID[status] })
  const visible = label ?? word
  return (
    <span className={`chip ${status}`}>
      <Icon name={STATUS_ICON[status]} size={13} />
      {visible === '' ? <span className="visually-hidden">{word}</span> : visible}
    </span>
  )
}

export const Notice = ({
  kind = 'warn',
  children
}: {
  kind?: 'ok' | 'warn' | 'fail'
  children: ReactNode
}): ReactNode => {
  const icon: IconName = kind === 'fail' ? 'alert' : kind === 'ok' ? 'check' : 'warn'
  return (
    <div className={`notice ${kind}`}>
      <Icon name={icon} size={16} />
      <div className="grow">{children}</div>
    </div>
  )
}

export const Field = ({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}): ReactNode => {
  return (
    <div className="field">
      <div className="field-label label">
        {label}
        {hint ? <span className="hint">{hint}</span> : null}
      </div>
      <div className="field-control">{children}</div>
    </div>
  )
}

export const Switch = ({
  checked,
  disabled,
  onChange,
  children
}: {
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}): ReactNode => {
  return (
    <label className="switch">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}

export const Segmented = <T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}): ReactNode => {
  return (
    <div className="segmented">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export const Diff = ({ text }: { text: string }): ReactNode => {
  return (
    <pre className="diff">
      {text.split('\n').map((line, index) => (
        <span
          key={index}
          className={
            line.startsWith('+')
              ? 'add'
              : line.startsWith('-')
                ? 'del'
                : line.startsWith('@@')
                  ? 'hunk'
                  : undefined
          }
        >
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

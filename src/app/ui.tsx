import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { CheckStatus } from '@shared/types'
import { Icon, type IconName } from './icons'

/** `/Users/me/dev/x` → `~/dev/x`, without needing the io layer. */
export function short(path: string): string {
  return path.replace(/^\/Users\/[^/]+/, '~')
}

/** The toolbar's action slot, published by the shell once it has mounted. */
export const ToolbarSlot = createContext<HTMLElement | null>(null)

/**
 * A view's primary action, rendered into the window toolbar instead of into
 * the page. Each screen still declares its own button next to the state the
 * button acts on; only where it lands is the shell's business.
 */
export function Toolbar({ children }: { children: ReactNode }): ReactNode {
  const slot = useContext(ToolbarSlot)
  return slot ? createPortal(children, slot) : null
}

export function Card({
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
}): ReactNode {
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

export function Rows({ children }: { children: ReactNode }): ReactNode {
  return <div className="rows">{children}</div>
}

export function Empty({ children }: { children: ReactNode }): ReactNode {
  return <p className="empty">{children}</p>
}

const STATUS_ICON: Record<CheckStatus, IconName> = {
  ok: 'check',
  warn: 'warn',
  fail: 'alert',
  skip: 'info'
}

export function Status({ status, label }: { status: CheckStatus; label?: string }): ReactNode {
  // Doctor passes `label=""` on purpose, to keep its rows' chips down to an
  // icon with nothing beside it — but `"" ?? status` still resolves to `""`,
  // since `??` only falls through on null/undefined, not on an empty
  // string. The icon that's left is `aria-hidden`, so the chip rendered
  // nothing at all to a screen reader: severity, on the app's diagnostic
  // screen, conveyed purely by colour and glyph. A deliberately empty label
  // still gets the status word, just moved into a visually-hidden span, so
  // the compact chip keeps its look and a screen reader still hears "ok" /
  // "warn" / "fail" / "skip" instead of silence.
  const visible = label ?? status
  return (
    <span className={`chip ${status}`}>
      <Icon name={STATUS_ICON[status]} size={13} />
      {visible === '' ? <span className="visually-hidden">{status}</span> : visible}
    </span>
  )
}

export function Notice({
  kind = 'warn',
  children
}: {
  kind?: 'ok' | 'warn' | 'fail'
  children: ReactNode
}): ReactNode {
  const icon: IconName = kind === 'fail' ? 'alert' : kind === 'ok' ? 'check' : 'warn'
  return (
    <div className={`notice ${kind}`}>
      <Icon name={icon} size={16} />
      <div className="grow">{children}</div>
    </div>
  )
}

export function Field({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}): ReactNode {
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

export function Switch({
  checked,
  disabled,
  onChange,
  children
}: {
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}): ReactNode {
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

export function Segmented<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}): ReactNode {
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

/** Colourises a unified diff: the preview is the point, so +/- must pop. */
export function Diff({ text }: { text: string }): ReactNode {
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

import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue
} from 'framer-motion'
import { useRef, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { NavLink } from 'react-router'
import { DOCK_SIZE_DEFAULTS, DOCK_SPRING } from '@config/dock'
import type { DockEntry } from '@models/dock'
import { Icon } from './icons'

const MotionNavLink = motion.create(NavLink)

export const Dock = ({
  items,
  baseSize = DOCK_SIZE_DEFAULTS.baseSize,
  magnified = DOCK_SIZE_DEFAULTS.magnified,
  reach = DOCK_SIZE_DEFAULTS.reach
}: {
  items: DockEntry[]
  baseSize?: number
  magnified?: number
  reach?: number
}): ReactNode => {
  const pointerX = useMotionValue(Number.POSITIVE_INFINITY)
  const reduceMotion = useReducedMotion()
  const intl = useIntl()

  return (
    <div className="dock-wrap">
      <nav
        className="dock"
        aria-label={intl.formatMessage({ id: 'dock.sectionsLabel' })}
        onMouseMove={reduceMotion ? undefined : (event) => pointerX.set(event.clientX)}
        onMouseLeave={reduceMotion ? undefined : () => pointerX.set(Number.POSITIVE_INFINITY)}
      >
        {items.map((item) => (
          <DockButton
            key={item.to}
            item={item}
            pointerX={pointerX}
            baseSize={baseSize}
            magnified={magnified}
            reach={reach}
          />
        ))}
      </nav>
    </div>
  )
}

const DockButton = ({
  item,
  pointerX,
  baseSize,
  magnified,
  reach
}: {
  item: DockEntry
  pointerX: MotionValue<number>
  baseSize: number
  magnified: number
  reach: number
}): ReactNode => {
  const ref = useRef<HTMLAnchorElement>(null)
  const [labelled, setLabelled] = useState(false)

  const offset = useTransform(pointerX, (x) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return Number.POSITIVE_INFINITY
    return x - rect.x - rect.width / 2
  })

  const size = useSpring(
    useTransform(offset, [-reach, 0, reach], [baseSize, magnified, baseSize]),
    DOCK_SPRING
  )
  const glyphScale = useTransform(size, [baseSize, magnified], [1, 1.175])

  return (
    <MotionNavLink
      ref={ref}
      to={item.to}
      end
      className="dock-item"
      aria-label={item.label}
      style={{ width: size, height: size }}
      // Plain DOM events, not framer-motion's onHoverStart/onHoverEnd: those
      // gesture props lose their "leave" half when the wrapped component is
      // react-router's NavLink, leaving the label stuck visible.
      onMouseEnter={() => setLabelled(true)}
      onMouseLeave={() => setLabelled(false)}
      onFocus={() => setLabelled(true)}
      onBlur={() => setLabelled(false)}
    >
      <motion.span className="dock-glyph" style={{ scale: glyphScale }}>
        <Icon name={item.icon} size={20} />
      </motion.span>

      {item.badge ? (
        <span className={item.badge.accent ? 'dock-badge accent' : 'dock-badge'}>
          {item.badge.value}
        </span>
      ) : null}

      <span className="dock-dot" aria-hidden="true" />

      <motion.span
        className="dock-label"
        initial={false}
        animate={labelled ? { opacity: 1, y: -12 } : { opacity: 0, y: -2 }}
        transition={{ duration: 0.16 }}
        role="tooltip"
        aria-hidden="true"
      >
        {item.label}
      </motion.span>
    </MotionNavLink>
  )
}

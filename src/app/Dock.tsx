import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions
} from 'framer-motion'
import { useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'

/**
 * A magnifying dock, in the macOS sense: items swell as the pointer nears
 * them, driven by a spring rather than a transition so the motion keeps its
 * momentum when the pointer changes direction.
 *
 * Adapted rather than transplanted. The reference implementation carries a
 * Tailwind vocabulary and no notion of a current page; this one speaks the
 * app's own classes and palette, and marks the active item the way a dock
 * should — a lime dot under it, the same language macOS uses for a running
 * app.
 */

const SPRING: SpringOptions = { mass: 0.1, stiffness: 150, damping: 12 }

export interface DockEntry {
  id: string
  label: string
  icon: IconName
  badge?: { value: number; accent?: boolean }
}

export function Dock({
  items,
  active,
  onSelect,
  baseSize = 46,
  magnified = 68,
  reach = 150
}: {
  items: DockEntry[]
  active: string
  onSelect: (id: string) => void
  /** Resting diameter of an item. */
  baseSize?: number
  /** Diameter directly under the pointer. */
  magnified?: number
  /** How far away the pointer starts to have an effect. */
  reach?: number
}): ReactNode {
  const pointerX = useMotionValue(Number.POSITIVE_INFINITY)

  return (
    <div className="dock-wrap">
      <motion.nav
        className="dock"
        aria-label="Sections"
        style={{ height: magnified + 22 }}
        onMouseMove={(event) => pointerX.set(event.clientX)}
        onMouseLeave={() => pointerX.set(Number.POSITIVE_INFINITY)}
      >
        {items.map((item) => (
          <DockButton
            key={item.id}
            item={item}
            active={item.id === active}
            pointerX={pointerX}
            baseSize={baseSize}
            magnified={magnified}
            reach={reach}
            onSelect={onSelect}
          />
        ))}
      </motion.nav>
    </div>
  )
}

function DockButton({
  item,
  active,
  pointerX,
  baseSize,
  magnified,
  reach,
  onSelect
}: {
  item: DockEntry
  active: boolean
  pointerX: MotionValue<number>
  baseSize: number
  magnified: number
  reach: number
  onSelect: (id: string) => void
}): ReactNode {
  const ref = useRef<HTMLButtonElement>(null)
  const [labelled, setLabelled] = useState(false)

  // Distance from the pointer to this item's centre, which is what the
  // magnification curve is sampled against.
  const offset = useTransform(pointerX, (x) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return Number.POSITIVE_INFINITY
    return x - rect.x - rect.width / 2
  })

  const size = useSpring(
    useTransform(offset, [-reach, 0, reach], [baseSize, magnified, baseSize]),
    SPRING
  )
  // The glyph grows with its container, otherwise a magnified item reads as a
  // small icon adrift in a large circle.
  const glyphScale = useTransform(size, [baseSize, magnified], [1, 1.35])

  return (
    <motion.button
      ref={ref}
      type="button"
      className="dock-item"
      aria-current={active}
      aria-label={item.label}
      style={{ width: size, height: size }}
      onClick={() => onSelect(item.id)}
      onHoverStart={() => setLabelled(true)}
      onHoverEnd={() => setLabelled(false)}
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
      >
        {item.label}
      </motion.span>
    </motion.button>
  )
}

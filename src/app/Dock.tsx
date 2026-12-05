import {
  motion,
  useMotionValue,
  useReducedMotion,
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
 *
 * It is always on screen. An earlier version tucked itself out of sight
 * whenever its resting rect overlapped a visible form control, or one held
 * focus, and came back when the pointer reached for the bottom edge: a lot
 * of live measurement spent on making the navigation absent at the moment
 * someone went looking for it. The page already reserves the bottom of its
 * scroll for the dock (`main`'s padding-bottom, and the scroll-padding that
 * keeps focus from landing underneath it), so a field the dock covers is
 * always one scroll — or one Tab, which scrolls on its own — from being
 * clear of it. That half of the bargain costs nothing and doesn't move the
 * navigation.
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
  magnified = 57,
  reach = 150
}: {
  items: DockEntry[]
  active: string
  onSelect: (id: string) => void
  /** Resting diameter of an item. */
  baseSize?: number
  /**
   * Diameter directly under the pointer. Half the swell this used to carry
   * (68px, +22 over the resting size): a literal macOS dock magnifies that
   * hard because it owns the bottom of a whole screen, while this one floats
   * over a window's worth of content and the circles ballooned across it.
   * +11 still reads as a dock answering the pointer without taking the page
   * over to do it.
   */
  magnified?: number
  /** How far away the pointer starts to have an effect. */
  reach?: number
}): ReactNode {
  const pointerX = useMotionValue(Number.POSITIVE_INFINITY)

  // CSS transitions can be blunted app-wide from one media-query block, but
  // this dock's magnification is driven straight out of a pointer position
  // and a spring, which no stylesheet can reach. `useReducedMotion` mirrors
  // the OS-level `prefers-reduced-motion` setting (and keeps listening if it
  // changes), so the two systems end up honouring the same preference
  // through the two different mechanisms each actually needs.
  const reduceMotion = useReducedMotion()

  return (
    <div className="dock-wrap">
      <nav
        className="dock"
        aria-label="Sections"
        // No explicit height here: the box is sized by its content (the items
        // plus the padding around them) so a magnified item grows the box
        // upward, and there's no empty band at rest for the pointer to fall
        // through without hitting anything.
        //
        // A plain `nav`, not a `motion.nav`: with the tuck gone this element
        // has no animated properties of its own left, and the magnification
        // all lives per-item below.
        //
        // `pointerX` starts, and by default stays, at +Infinity — which the
        // per-item transform below already clamps to `baseSize`, the exact
        // resting size. Magnification only exists because moving the mouse
        // pushes a finite value through it. Leaving these two handlers
        // disconnected under reduced motion means that number never moves:
        // every item reads `baseSize` forever and the spring beneath it has
        // nothing to ever animate towards, which is a plainer way to get "no
        // magnification, no spring" than threading a flag through each
        // item's own transform.
        onMouseMove={reduceMotion ? undefined : (event) => pointerX.set(event.clientX)}
        onMouseLeave={reduceMotion ? undefined : () => pointerX.set(Number.POSITIVE_INFINITY)}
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
      </nav>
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
  // small icon adrift in a large circle. The top of this range is halved in
  // step with `magnified` — the endpoints follow the new sizes on their own,
  // but the amount of growth doesn't, and the old 1.35 against the smaller
  // circle would crowd the glyph against its own border.
  const glyphScale = useTransform(size, [baseSize, magnified], [1, 1.175])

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

      {/* Permanently in the DOM (just faded to opacity 0 at rest) so it can
          animate in on hover/focus rather than mount fresh each time — but
          that means a screen reader sees it sitting right next to a button
          that already has this exact text as its aria-label. Without
          aria-hidden it's announced twice for every dock item. */}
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
    </motion.button>
  )
}

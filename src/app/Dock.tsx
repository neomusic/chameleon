import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions
} from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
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

// How far the tucked dock slides down. Also the amount subtracted back out
// when reconstructing its resting position in the overlap check below, so
// the two can never drift apart.
const TUCK_Y = 140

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
  mainRef,
  baseSize = 46,
  magnified = 68,
  reach = 150
}: {
  items: DockEntry[]
  active: string
  onSelect: (id: string) => void
  /** The scrollable page the dock floats over. Read-only here: used to find
   * whatever `input`/`select`/`textarea` elements are currently on screen,
   * so the dock can get out from in front of one it's sitting on, and to
   * tell whether the currently focused element is one of them. */
  mainRef: RefObject<HTMLElement | null>
  /** Resting diameter of an item. */
  baseSize?: number
  /** Diameter directly under the pointer. */
  magnified?: number
  /** How far away the pointer starts to have an effect. */
  reach?: number
}): ReactNode {
  const pointerX = useMotionValue(Number.POSITIVE_INFINITY)
  const navRef = useRef<HTMLElement>(null)
  const [tucked, setTucked] = useState(false)

  /**
   * How close to the bottom edge the pointer has to get before the dock
   * comes back out whatever else is going on. Tucking away from a form
   * control is right until it is the *only* way to another tab: with the
   * rule editor open, its fields cover the dock's resting position for as
   * long as the editor is open, which left a mouse-only user with no path
   * to another screen at all — and the editor's own hint sends them to the
   * Keys tab. This is the macOS "hide the Dock automatically" bargain: it
   * stays out of the way until you deliberately reach for the edge.
   */
  const REVEAL_EDGE = 16
  const pointerAtEdge = useRef(false)

  // CSS transitions can be blunted app-wide from one media-query block, but
  // this dock's magnification is driven straight out of a pointer position
  // and a spring, which no stylesheet can reach. `useReducedMotion` mirrors
  // the OS-level `prefers-reduced-motion` setting (and keeps listening if it
  // changes), so the two systems end up honouring the same preference
  // through the two different mechanisms each actually needs.
  const reduceMotion = useReducedMotion()

  // What offset is actually on screen right now, kept outside render so the
  // measurement below can always ask "where would the dock be at rest", even
  // mid-animation. Measuring the live, possibly-translated rect instead would
  // create a feedback loop: tucking moves the dock clear of whatever it
  // overlapped, which would read as newly clear, untuck, and immediately
  // re-tuck, forever.
  const appliedOffset = useRef(0)
  useEffect(() => {
    appliedOffset.current = tucked ? TUCK_Y : 0
  }, [tucked])

  // One evaluation, re-run from scratch every time something might have
  // changed the answer, rather than a set of booleans that each remember the
  // last event they saw. A remembered "the user scrolled down" or "a field
  // was focused" is exactly what goes stale: close an editor — Cancel, Done,
  // or collapsing the "Add folder" form all remove its fields from the DOM —
  // and a flag that latched true on the way in has nothing left to tell it
  // to go back to false. Recomputing from the live DOM every time has no
  // such memory to go stale.
  useEffect(() => {
    const main = mainRef.current
    const nav = navRef.current
    if (!main || !nav) return

    let frame = 0
    const measure = (): void => {
      frame = 0

      // Obstructed: the dock's resting rect — reconstructed by undoing
      // whatever offset is currently applied — overlaps a visible form
      // control. Only input/select/textarea count; buttons, summaries and
      // links are large and forgiving, and counting them would make the
      // dock flicker in and out while, say, scrolling the diff list on the
      // Changes screen.
      const live = nav.getBoundingClientRect()
      const offset = appliedOffset.current
      const rect = {
        top: live.top - offset,
        bottom: live.bottom - offset,
        left: live.left,
        right: live.right
      }
      let obstructed = false
      for (const el of main.querySelectorAll('input, select, textarea')) {
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        if (r.left < rect.right && r.right > rect.left && r.top < rect.bottom && r.bottom > rect.top) {
          obstructed = true
          break
        }
      }

      // Focused: `document.activeElement` is a form control that still
      // belongs to the document and sits inside `main`. `isConnected` is the
      // part that matters most — an element an editor's Cancel button just
      // removed can still be `document.activeElement` for a moment, and
      // without this check that moment would be read as "a field is
      // focused" forever, since nothing left in the DOM can ever un-focus it.
      const active = document.activeElement
      const isControl =
        active instanceof HTMLElement && ['input', 'select', 'textarea'].includes(active.tagName.toLowerCase())
      const formFocused = isControl && active.isConnected && main.contains(active)

      // Dock-focused overrides both of the above: a keyboard user tabbing
      // onto the nav itself has to be able to reach and see it regardless of
      // what else is going on.
      const dockFocused = active !== null && nav.contains(active)

      setTucked((obstructed || formFocused) && !dockFocused && !pointerAtEdge.current)
    }

    // Several of the listeners below can fire in the same tick (a scroll
    // plus a layout change, say); coalesce them so a burst of events
    // measures once a frame rather than once an event.
    const schedule = (): void => {
      if (!frame) frame = requestAnimationFrame(measure)
    }

    // Reaching for the bottom edge is the one gesture that outranks
    // "something is in the way", so it only re-measures when the answer
    // actually flips rather than on every pixel of travel.
    const trackPointer = (event: PointerEvent): void => {
      const atEdge = event.clientY >= window.innerHeight - REVEAL_EDGE
      if (atEdge === pointerAtEdge.current) return
      pointerAtEdge.current = atEdge
      schedule()
    }

    schedule()
    main.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    window.addEventListener('pointermove', trackPointer)
    const observer = new MutationObserver(schedule)
    observer.observe(main, { childList: true, subtree: true })

    return () => {
      if (frame) cancelAnimationFrame(frame)
      main.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
      window.removeEventListener('pointermove', trackPointer)
      observer.disconnect()
    }
  }, [mainRef])

  return (
    <div className="dock-wrap">
      <motion.nav
        ref={navRef}
        className={tucked ? 'dock tucked' : 'dock'}
        aria-label="Sections"
        // No explicit height here: the box is sized by its content (the
        // items plus the padding below them) so a magnified item grows the
        // box upward, and there's no empty band at rest for the pointer to
        // fall through without hitting anything.
        initial={false}
        animate={{ y: tucked ? TUCK_Y : 0, opacity: tucked ? 0 : 1 }}
        // The tuck itself is a functional behaviour — the dock has to get out
        // from in front of a form control whether or not motion is wanted —
        // so reduced motion collapses it to an instant cut rather than
        // cancelling it outright. `reduceMotion` is `null` for the first
        // render or so, until the hook has actually read the media query;
        // treating that as "motion is fine" is the same default every other
        // animation in this file already assumes.
        transition={{ duration: reduceMotion ? 0 : 0.18 }}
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

import { type ReactNode } from 'react'
import folderBasic from '@boxicons/core/svg/basic/bx-folder.svg?raw'
import folderFilled from '@boxicons/core/svg/filled/bx-folder.svg?raw'
import folderOpenBasic from '@boxicons/core/svg/basic/bx-folder-open.svg?raw'
import folderOpenFilled from '@boxicons/core/svg/filled/bx-folder-open.svg?raw'
import keyBasic from '@boxicons/core/svg/basic/bx-key.svg?raw'
import keyFilled from '@boxicons/core/svg/filled/bx-key.svg?raw'
import shieldBasic from '@boxicons/core/svg/basic/bx-check-shield.svg?raw'
import shieldFilled from '@boxicons/core/svg/filled/bx-check-shield.svg?raw'
import branchBasic from '@boxicons/core/svg/basic/bx-git-branch.svg?raw'
import branchFilled from '@boxicons/core/svg/filled/bx-git-branch.svg?raw'
import plusBasic from '@boxicons/core/svg/basic/bx-plus.svg?raw'
import plusFilled from '@boxicons/core/svg/filled/bx-plus.svg?raw'
import trashBasic from '@boxicons/core/svg/basic/bx-trash.svg?raw'
import trashFilled from '@boxicons/core/svg/filled/bx-trash.svg?raw'
import pencilBasic from '@boxicons/core/svg/basic/bx-pencil.svg?raw'
import pencilFilled from '@boxicons/core/svg/filled/bx-pencil.svg?raw'
import upBasic from '@boxicons/core/svg/basic/bx-chevron-up.svg?raw'
import upFilled from '@boxicons/core/svg/filled/bx-chevron-up.svg?raw'
import downBasic from '@boxicons/core/svg/basic/bx-chevron-down.svg?raw'
import downFilled from '@boxicons/core/svg/filled/bx-chevron-down.svg?raw'
import checkBasic from '@boxicons/core/svg/basic/bx-check.svg?raw'
import checkFilled from '@boxicons/core/svg/filled/bx-check.svg?raw'
import xBasic from '@boxicons/core/svg/basic/bx-x.svg?raw'
import xFilled from '@boxicons/core/svg/filled/bx-x.svg?raw'
import warnBasic from '@boxicons/core/svg/basic/bx-alert-triangle.svg?raw'
import warnFilled from '@boxicons/core/svg/filled/bx-alert-triangle.svg?raw'
import alertBasic from '@boxicons/core/svg/basic/bx-alert-circle.svg?raw'
import alertFilled from '@boxicons/core/svg/filled/bx-alert-circle.svg?raw'
import infoBasic from '@boxicons/core/svg/basic/bx-info-circle.svg?raw'
import infoFilled from '@boxicons/core/svg/filled/bx-info-circle.svg?raw'
import historyBasic from '@boxicons/core/svg/basic/bx-history.svg?raw'
import historyFilled from '@boxicons/core/svg/filled/bx-history.svg?raw'
import lockBasic from '@boxicons/core/svg/basic/bx-lock.svg?raw'
import lockFilled from '@boxicons/core/svg/filled/bx-lock.svg?raw'
import userBasic from '@boxicons/core/svg/basic/bx-user.svg?raw'
import userFilled from '@boxicons/core/svg/filled/bx-user.svg?raw'
import mailBasic from '@boxicons/core/svg/basic/bx-envelope.svg?raw'
import mailFilled from '@boxicons/core/svg/filled/bx-envelope.svg?raw'
import cogBasic from '@boxicons/core/svg/basic/bx-cog.svg?raw'
import cogFilled from '@boxicons/core/svg/filled/bx-cog.svg?raw'
import refreshBasic from '@boxicons/core/svg/basic/bx-refresh-ccw-alt.svg?raw'
import refreshFilled from '@boxicons/core/svg/filled/bx-refresh-ccw-alt.svg?raw'
import downloadBasic from '@boxicons/core/svg/basic/bx-archive-arrow-down.svg?raw'
import downloadFilled from '@boxicons/core/svg/filled/bx-archive-arrow-down.svg?raw'

/**
 * Boxicons duotone.
 *
 * Boxicons renders duotone by layering its two sets rather than shipping a
 * third one: the filled glyph underneath, tinted and faded, with the outline
 * on top. Both layers come from the npm package, so nothing is fetched at
 * runtime.
 */
const SETS = {
  folder: [folderBasic, folderFilled],
  folderOpen: [folderOpenBasic, folderOpenFilled],
  key: [keyBasic, keyFilled],
  shield: [shieldBasic, shieldFilled],
  branch: [branchBasic, branchFilled],
  plus: [plusBasic, plusFilled],
  trash: [trashBasic, trashFilled],
  pencil: [pencilBasic, pencilFilled],
  up: [upBasic, upFilled],
  down: [downBasic, downFilled],
  check: [checkBasic, checkFilled],
  x: [xBasic, xFilled],
  warn: [warnBasic, warnFilled],
  alert: [alertBasic, alertFilled],
  info: [infoBasic, infoFilled],
  history: [historyBasic, historyFilled],
  lock: [lockBasic, lockFilled],
  user: [userBasic, userFilled],
  mail: [mailBasic, mailFilled],
  cog: [cogBasic, cogFilled],
  refresh: [refreshBasic, refreshFilled],
  download: [downloadBasic, downloadFilled]
} satisfies Record<string, [string, string]>

export type IconName = keyof typeof SETS

const INNER = /<svg[^>]*>([\s\S]*)<\/svg>/

function inner(svg: string): string {
  return INNER.exec(svg)?.[1] ?? ''
}

export function Icon({
  name,
  size = 18,
  className
}: {
  name: IconName
  size?: number
  className?: string
}): ReactNode {
  const [basic, filled] = SETS[name]
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <g className="icon-back" dangerouslySetInnerHTML={{ __html: inner(filled) }} />
      <g className="icon-front" dangerouslySetInnerHTML={{ __html: inner(basic) }} />
    </svg>
  )
}

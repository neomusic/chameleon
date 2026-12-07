import type { SpringOptions } from 'framer-motion'

export const DOCK_SPRING: SpringOptions = { mass: 0.1, stiffness: 150, damping: 12 }

export const DOCK_SIZE_DEFAULTS = { baseSize: 46, magnified: 57, reach: 150 } as const

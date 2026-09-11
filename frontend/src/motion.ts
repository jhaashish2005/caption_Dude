import spec from '../../shared/motion.json'
import type { BurnStyle } from './types'

export interface AnimRecipe {
  ms?: number
  color?: boolean
  fill?: boolean
  alpha?: [number, number][]
  scale?: [number, number][]
  dy?: [number, number][]
  blur?: [number, number][]
}

interface MotionSpec {
  version: number
  speed: { default: number; min: number; max: number }
  wordAnim: Record<string, AnimRecipe>
  entryAnim: Record<string, AnimRecipe>
  exitAnim: Record<string, AnimRecipe>
}

export const motion = spec as unknown as MotionSpec

export const speedOf = (style: BurnStyle): number =>
  Math.min(motion.speed.max, Math.max(motion.speed.min, style.animationSpeed ?? motion.speed.default))

/** Effective wall-clock ms for an animation, honouring the animation-speed multiplier. */
export const effMs = (recipe: AnimRecipe | undefined, style: BurnStyle): number => {
  const base = recipe?.ms ?? 0
  if (!base) return 0
  const s = speedOf(style)
  return Math.max(1, Math.round(base / s))
}

const entryRecipe = (style: BurnStyle): AnimRecipe => motion.entryAnim[style.entryAnimation ?? 'none'] ?? {}
const exitRecipe = (style: BurnStyle): AnimRecipe => motion.exitAnim[style.exitAnimation ?? 'none'] ?? {}
const wordRecipe = (style: BurnStyle): AnimRecipe => motion.wordAnim[style.wordAnimation ?? 'none'] ?? {}

export const entryMs = (style: BurnStyle): number => effMs(entryRecipe(style), style)
export const exitMs = (style: BurnStyle): number => effMs(exitRecipe(style), style)
export const wordMs = (style: BurnStyle): number => effMs(wordRecipe(style), style)

export interface AnimCurve {
  alphaFrom: number
  alphaTo: number
  scaleFrom: number
  scaleTo: number
  dyFrom: number
  dyTo: number
}

/** Bake a recipe into concrete start/end values (deltas are fractions of canvas height). */
export function curve(recipe: AnimRecipe | undefined): AnimCurve {
  const r = recipe ?? {}
  const a = r.alpha?.[0] ?? [1, 1]
  const s = r.scale?.[0] ?? [1, 1]
  const d = r.dy?.[0] ?? [0, 0]
  const aTo = r.alpha?.[r.alpha.length - 1] ?? [a[0], a[1]]
  const sTo = r.scale?.[r.scale.length - 1] ?? [s[0], s[1]]
  const dTo = r.dy?.[r.dy.length - 1] ?? [d[0], d[1]]
  // Each step is a [percent, value] milestone; start/end are the *values*.
  return {
    alphaFrom: a[1],
    alphaTo: aTo[1],
    scaleFrom: s[1],
    scaleTo: sTo[1],
    dyFrom: d[1],
    dyTo: dTo[1],
  }
}

export const entryCurve = (style: BurnStyle): AnimCurve => curve(entryRecipe(style))
export const exitCurve = (style: BurnStyle): AnimCurve => curve(exitRecipe(style))
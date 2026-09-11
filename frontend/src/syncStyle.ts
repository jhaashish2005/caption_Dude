import spec from '../../shared/sync_styles.json'
import type { BurnStyle, CaptionSyncStyle, WordBehavior } from './types'

export interface SyncStyleRecipe {
  label?: string
  behavior: WordBehavior | null
  word: string | null
  focus?: boolean
}

type SyncStyleSpec = Record<CaptionSyncStyle | string, SyncStyleRecipe>

export const syncStyles = spec as unknown as SyncStyleSpec

export const syncStyleActive = (style: BurnStyle): boolean =>
  !!style.syncStyle && style.syncStyle !== 'default' && !!syncStyles[style.syncStyle]

/**
 * Effective speech-sync behavior for a style: when a syncStyle is selected it
 * wins over the template's own wordBehavior/wordAnimation (the design — font,
 * colors, boxes, layout — always stays the template's). Mirrors the recipe in
 * backend/ass_render.py so preview === export.
 */
export function effectiveSyncStyle(style: BurnStyle): SyncStyleRecipe {
  const id = style.syncStyle ?? 'default'
  return syncStyles[id] ?? syncStyles.default
}
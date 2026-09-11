import type { Video } from './types'

export type FormatId = 'auto' | '9:16' | '4:5' | '1:1' | '16:9'

export interface FormatPreset {
  id: FormatId
  label: string
  dims: string
  sub: string
  width: number
  height: number
}

export const FORMAT_PRESETS: FormatPreset[] = [
  { id: 'auto', label: 'Auto', dims: 'Match source', sub: 'Detect from video', width: 0, height: 0 },
  { id: '9:16', label: '9:16 Portrait', dims: '1080 × 1920', sub: 'Reels · Shorts · TikTok', width: 1080, height: 1920 },
  { id: '4:5', label: '4:5 Portrait', dims: '1080 × 1350', sub: 'Instagram Portrait', width: 1080, height: 1350 },
  { id: '1:1', label: '1:1 Square', dims: '1080 × 1080', sub: 'Square Social', width: 1080, height: 1080 },
  { id: '16:9', label: '16:9 Landscape', dims: '1920 × 1080', sub: 'YouTube · Desktop', width: 1920, height: 1080 },
]

const PRESET_RATIO: Record<string, number> = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '1:1': 1,
  '16:9': 16 / 9,
}

export function closestFormatId(width?: number | null, height?: number | null): FormatId {
  if (!width || !height || width <= 0 || height <= 0) return '16:9'
  const ratio = width / height
  let best: FormatId = '16:9'
  let bestDelta = Infinity
  for (const [id, r] of Object.entries(PRESET_RATIO)) {
    const delta = Math.abs(ratio - r)
    if (delta < bestDelta) {
      bestDelta = delta
      best = id as FormatId
    }
  }
  return best
}

export interface ResolvedCanvas {
  ratioId: FormatId
  width: number
  height: number
  label: string
  dimsLabel: string
}

export function resolveCanvas(video: Video, canvas: { mode?: string; aspectRatio?: string } | null | undefined): ResolvedCanvas {
  const blue = canvas?.mode === 'manual' && canvas?.aspectRatio && canvas.aspectRatio in PRESET_RATIO
  const manual = Boolean(blue)
  if (manual) {
    const ratioId = canvas!.aspectRatio as FormatId
    const preset = FORMAT_PRESETS.find((p) => p.id === ratioId)!
    return {
      ratioId,
      width: preset.width,
      height: preset.height,
      label: preset.label,
      dimsLabel: preset.dims,
    }
  }
  // Auto: export at the source's native resolution (no rescaling).
  const ratioId = closestFormatId(video.width, video.height)
  const preset = FORMAT_PRESETS.find((p) => p.id === ratioId)!
  const w = video.width && video.width > 0 ? video.width : preset.width
  const h = video.height && video.height > 0 ? video.height : preset.height
  return {
    ratioId,
    width: w,
    height: h,
    label: 'Auto',
    dimsLabel: `${w} × ${h}`,
  }
}

export interface SafeZone {
  top: number
  bottom: number
  left: number
  right: number
}

export function safeZoneFor(ratioId: FormatId): SafeZone {
  switch (ratioId) {
    case '9:16':
      return { top: 0.14, bottom: 0.13, left: 0.06, right: 0.06 }
    case '4:5':
      return { top: 0.12, bottom: 0.11, left: 0.06, right: 0.06 }
    case '1:1':
      return { top: 0.1, bottom: 0.1, left: 0.08, right: 0.08 }
    default:
      return { top: 0.09, bottom: 0.09, left: 0.1, right: 0.1 }
  }
}

export function clampToSafeZone(x: number, y: number, ratioId: FormatId): { x: number; y: number } {
  const z = safeZoneFor(ratioId)
  return {
    x: Math.min(1 - z.right, Math.max(z.left, x)),
    y: Math.min(1 - z.bottom, Math.max(z.top, y)),
  }
}

export function formatDims(w?: number | null, h?: number | null): string {
  if (!w || !h) return '—'
  return `${w} × ${h}`
}
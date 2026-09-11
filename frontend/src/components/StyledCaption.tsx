import { useEffect, useState, type CSSProperties } from 'react'
import type { AnimMode, BurnStyle, Cue, Word } from '../types'
import { clampToSafeZone, type FormatId } from '../canvas'
import { entryCurve, entryMs, exitCurve, exitMs, motion, wordMs } from '../motion'
import { effectiveSyncStyle, syncStyleActive } from '../syncStyle'

interface Props {
  cue: Cue
  current: number
  width: number
  height: number
  style: BurnStyle
  onClick?: () => void
  referenceHeight?: number
  safeRatio?: FormatId
  /** Static display (paused / no active cue): show every word entered in the
      base text colour with no word highlighted, so colour/style edits are
      immediately visible without a playing cue. */
  idle?: boolean
}

function applyCase(word: string, mode: string | undefined): string {
  if (!mode || mode === 'none') return word
  if (mode === 'uppercase') return word.toUpperCase()
  if (mode === 'lowercase') return word.toLowerCase()
  if (mode === 'capitalize') return word.charAt(0).toUpperCase() + word.slice(1)
  return word
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export default function StyledCaption({ cue, current, height, style, onClick, referenceHeight = 720, safeRatio, idle = false }: Props) {
  const words: Word[] = cue.words || []
  const maxWords = style.maxWords && style.maxWords > 0 ? style.maxWords : null
  const shown = maxWords ? words.slice(0, maxWords) : words
  const fontSize = style.fontSize ?? 34
  // font sizes are defined against a 720p reference; scale proportionally to the
  // on-screen display height so the preview matches the export exactly for any
  // aspect ratio / canvas format.
  const scale = height > 0 ? height / referenceHeight : 1
  const fs = Math.max(10, Math.round(fontSize * scale))

  let px = style.positionX ?? 0.5
  let py = style.positionY ?? 0.86
  if (safeRatio) {
    const clamped = clampToSafeZone(px, py, safeRatio)
    px = clamped.x
    py = clamped.y
  } else {
    px = Math.min(0.92, Math.max(0.08, px))
    py = Math.min(0.9, Math.max(0.08, py))
  }

  const color = style.primaryColor ?? '#FFFFFF'
  const outlineColor = style.outlineColor ?? '#000000'
  const shadowColor = style.shadowColor ?? outlineColor
  const highlight = style.highlightColor ?? '#FFB6A6'
  const secondary = style.secondaryColor ?? highlight
  const inactiveColor = style.inactiveColor ?? color
  // Speech-sync style: when one is selected it wins over the template's own
  // wordBehavior/wordAnimation; the template's design always stays intact.
  const sync = effectiveSyncStyle(style)
  const useSync = syncStyleActive(style)
  const wordBehavior = useSync && sync.behavior ? sync.behavior : (style.wordBehavior ?? 'none')
  const highlightBehavior = wordBehavior !== 'none' && wordBehavior !== 'alternate'
  const alternateColors = wordBehavior === 'alternate'
  const outline = style.outline ?? 0
  const shadow = style.shadow ?? 0
  const glow = style.glow !== false && !!style.glowColor
  const letterSpacing = style.letterSpacing ?? 0
  const lineHeight = style.lineHeight ?? 1.15
  const fontWeight = style.fontWeight ?? (style.bold ? 'bold' : 'normal')
  const font = style.font ?? 'Arial'

  // Shared motion data (the same spec the export's ASS renderer consumes).
  const wordMode = useSync && sync.word ? (sync.word as AnimMode) : (style.wordAnimation ?? 'none')
  const exitMode = style.exitAnimation ?? 'none'
  const eMs = entryMs(style)
  const wMs = wordMs(style)
  const xMs = exitMs(style)
  const inCurve = entryCurve(style)
  const outCurve = exitCurve(style)
  const karaoke = wordMode === 'karaoke'
  const highlightMode = wordMode === 'highlight'
  const focusWord = useSync && !!sync.focus
  // Focus Word shows one word at a time — that word must sit exactly on the
  // caption's styled position (x/y/alignment). Suppress the per-word entry
  // travel (slide/scale-in) so the focused word crossfades in place and never
  // wanders off the anchor; the spoken-word pop still plays centred.
  const holdEntry = focusWord
  const trustExit = exitMode !== 'none' && xMs > 0
  const useEntryAnim = style.entryAnimation !== 'none' && eMs > 0

  // Words start in their entry-from state; we flip to "entered" one tick after
  // mount so the entry plays even for the very first word of a cue.
  const [settled, setSettled] = useState(false)
  useEffect(() => setSettled(true), [])

  const textAlignMap: Record<number, CSSProperties['textAlign']> = { 1: 'left', 2: 'center', 3: 'right' }
  const halign: CSSProperties['textAlign'] = textAlignMap[((style.alignment ?? 2) - 1) % 3 + 1] || 'center'

  const showBox = style.showBox !== false && !!style.backColor
  const boxColor = style.backColor ?? '#000000'

  const wordBoxMode = style.wordBox ?? 'none'
  const markerMode = wordBoxMode === 'marker'
  const pillMode = wordBoxMode === 'pill'
  const bubbleMode = wordBoxMode === 'bubble'
  const showWordBox = pillMode || bubbleMode || markerMode
  const boxRadius = style.boxRadius ?? (pillMode ? 999 : 8)
  const boxPadX = style.boxPadX ?? (pillMode ? 9 : 6)
  const boxPadY = style.boxPadY ?? (pillMode || bubbleMode ? 3 : 2)
  const boxFill = style.boxColor ?? '#1E293B'
  const boxFillActive = style.boxActiveColor ?? highlight
  const markerText = style.markerTextColor ?? '#111827'

  const textShadow = glow
    ? `0 0 ${(boxRadius || 6) + 6}px ${style.glowColor}, 0 0 ${(boxRadius || 6) + 18}px ${style.glowColor}`
    : shadow
      ? `${shadow}px ${shadow}px 0px ${shadowColor}`
      : undefined

  // Entry travel — a CSS transition (opacity + transform) written from the same
  // motion recipe the ASS export uses, so both share timing & distance.
  const dyEnterPx = inCurve.dyFrom * height
  const entryTransition = useEntryAnim && !holdEntry
    ? `opacity ${eMs}ms ease-out, transform ${eMs}ms ease-out`
    : useEntryAnim
      ? `opacity ${eMs}ms ease-out`
      : undefined
  const entryStartTransform = useEntryAnim && !holdEntry
    ? `translateY(${dyEnterPx}px) scale(${inCurve.scaleFrom})`
    : undefined
  const entryMode = style.entryAnimation ?? 'none'
  const entryBlur = (motion.entryAnim[entryMode]?.blur?.[0]?.[1] ?? 0) as number
  const entryFilter = useEntryAnim && entryBlur > 0 ? `blur(${entryBlur}px)` : undefined
  const dyExitPx = outCurve.dyTo * height
  const dyVar = `${Math.max(dyEnterPx, dyExitPx)}px`

  const containerStyle: CSSProperties = {
    position: 'absolute',
    left: `${px * 100}%`,
    top: `${py * 100}%`,
    transform: 'translate(-50%, -50%)',
    maxWidth: '92%',
    cursor: onClick ? 'pointer' : undefined,
    pointerEvents: onClick ? 'auto' : 'none',
    zIndex: 1,
  }

  const boxStyle: CSSProperties = {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: style.maxLines && style.maxLines > 0 ? style.maxLines : undefined,
    overflow: 'hidden',
    fontFamily: font,
    fontSize: fs,
    color,
    fontWeight,
    letterSpacing: `${letterSpacing}px`,
    lineHeight,
    textAlign: halign,
    padding: showWordBox ? `${boxPadY}px 6px` : '4px 10px',
    borderRadius: showWordBox ? 4 : 4,
    background: showBox && !showWordBox ? boxColor : undefined,
    textShadow,
    WebkitTextStroke: outline ? `${Math.min(4, outline)}px ${outlineColor}` : undefined,
    whiteSpace: 'pre-wrap',
  }

  const wordInner = (w: Word, i: number, entered: boolean, active: boolean, leaving: boolean, moving: boolean, progress: number) => {
    // Karaoke keeps the spoken word in its base colour and sweeps highlight over
    // it via the overlay; the active word always carries the base "Text colour"
    // (highlight stays an accent for karaoke / marker / box fills — same as the
    // ASS burn).
    const dimInactive = highlightBehavior || karaoke
    const notActiveColor = dimInactive && !active && inactiveColor !== color ? inactiveColor : undefined
    const toneColor = alternateColors && !active ? (i % 2 === 0 ? color : secondary) : undefined
    const boxFillThis = showWordBox
      ? markerMode && !active
        ? undefined
        : active
          ? boxFillActive
          : boxFill
      : undefined
    const thisColor = markerMode && active ? markerText : notActiveColor || toneColor || color

    // Active-word emphasis (pop / bounce / slide-up / fade) — plays once while spoken.
    const wordAnim: string | undefined =
      active && moving && wMs > 0 && wordMode !== 'none' && !karaoke && !highlightMode
        ? `cap-word-${wordMode} ${wMs}ms ease-out both`
        : undefined

    // Karaoke: the spoken word sweeps left→right (clip-path overlay matching \kf).
    const overlaid =
      karaoke && active && moving ? (
        <span
          className="cap-karaoke-fill"
          style={{
            color: highlight,
            clipPath: `inset(0 ${(100 - progress * 100).toFixed(1)}% 0 0)`,
            WebkitClipPath: `inset(0 ${(100 - progress * 100).toFixed(1)}% 0 0)`,
          }}
        >
          {applyCase(w.word, style.textCase)}
          {i < shown.length - 1 ? '\u00A0' : ''}
        </span>
      ) : null

const visible = entered && !leaving
    const hiddenFocus = !idle && focusWord && !active
    const exitAnim: string | undefined =
      leaving && trustExit ? `cap-out-${exitMode} ${xMs}ms ease-out forwards` : undefined

    return (
      <span
        key={i}
        className="cap-word"
        style={{
          display: hiddenFocus ? 'none' : undefined,
          color: thisColor,
          background: boxFillThis,
          borderRadius: boxFillThis ? boxRadius : undefined,
          padding: boxFillThis ? `${boxPadY}px ${boxPadX}px` : undefined,
          margin: showWordBox ? '2px 1px' : undefined,
          ['--an-ms' as string]: wMs > 0 && wordAnim ? `${wMs}ms` : undefined,
          ['--an-dy' as string]: dyVar,
          opacity: visible ? 1 : 0,
          transform: entryStartTransform,
          transition: entryTransition ? `${entryTransition}${entryFilter ? `, filter ${eMs}ms ease-out` : ''}` : undefined,
          filter: entered && !leaving ? undefined : entryFilter,
          animation: wordAnim || exitAnim,
        }}
      >
        {applyCase(w.word, style.textCase)}
        {i < shown.length - 1 ? '\u00A0' : ''}
        {overlaid}
      </span>
    )
  }

  return (
    <div style={containerStyle} onClick={(e) => { e.stopPropagation(); onClick?.() }}>
      <span style={boxStyle}>
        {shown.length
          ? shown.map((w, i) => {
              const entered = idle ? true : settled && current >= w.start
              const active = idle ? false : current >= w.start && current < w.end
              const leaving = idle ? false : current >= cue.end && trustExit
              const moving = idle ? false : current < cue.end
              const span = Math.max(0.001, (w.end || w.start + 0.1) - w.start)
              const progress = clamp01((current - w.start) / span)
              return wordInner(w, i, entered, active, leaving, moving, progress)
            })
          : cue.text}
      </span>
    </div>
  )
}
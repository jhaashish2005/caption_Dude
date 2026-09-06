import type { BurnStyle, Cue, Word } from '../types'

interface Props {
  cue: Cue
  current: number
  width: number
  height: number
  style: BurnStyle
  onClick?: () => void
}

const WORD_ANIM: Record<string, string> = {
  pop: 'cue-pop 0.28s cubic-bezier(0.34,1.56,0.64,1) both',
  fade: 'cue-fade 0.3s ease both',
  'slide-up': 'cue-slide-up 0.3s ease both',
  bounce: 'cue-bounce 0.35s ease both',
}

function animFor(mode: string | undefined): string {
  return WORD_ANIM[mode ?? 'none'] || ''
}

function applyCase(word: string, mode: string | undefined): string {
  if (!mode || mode === 'none') return word
  if (mode === 'uppercase') return word.toUpperCase()
  if (mode === 'lowercase') return word.toLowerCase()
  if (mode === 'capitalize') return word.charAt(0).toUpperCase() + word.slice(1)
  return word
}

export default function StyledCaption({ cue, current, width, height, style, onClick }: Props) {
  const words: Word[] = cue.words || []
  const maxWords = style.maxWords && style.maxWords > 0 ? style.maxWords : null
  const shown = maxWords ? words.slice(0, maxWords) : words
  const fontSize = style.fontSize ?? 34
  // Scale so fonts look consistent regardless of the player's on-screen size
  // (relative to a ~1280px reference width / 720px reference height).
  const scaleX = width > 0 ? width / 1280 : 1
  const scaleY = height > 0 ? height / 720 : 1
  const scale = Math.min(1.6, Math.max(0.55, (scaleX + scaleY) / 2))
  const fs = Math.max(12, Math.round(fontSize * scale))

  const px = Math.min(0.92, Math.max(0.08, style.positionX ?? 0.5))
  const py = Math.min(0.9, Math.max(0.08, style.positionY ?? 0.86))

  const color = style.primaryColor ?? '#FFFFFF'
  const outlineColor = style.outlineColor ?? '#000000'
  const shadowColor = style.shadowColor ?? outlineColor
  const highlight = style.highlightColor ?? '#FFD400'
  const inactiveColor = style.inactiveColor ?? color
  const highlightBehavior = (style.wordBehavior ?? 'none') !== 'none'
  const outline = style.outline ?? 0
  const shadow = style.shadow ?? 0
  const letterSpacing = style.letterSpacing ?? 0
  const lineHeight = style.lineHeight ?? 1.15
  const fontWeight = style.fontWeight ?? (style.bold ? 'bold' : 'normal')
  const font = style.font ?? 'Arial'

  const showBox = style.showBox !== false && !!style.backColor
  const boxColor = style.backColor ?? '#000000'

  const textAlignMap: Record<number, React.CSSProperties['textAlign']> = { 1: 'left', 2: 'center', 3: 'right' }
  const halign: React.CSSProperties['textAlign'] = textAlignMap[((style.alignment ?? 2) - 1) % 3 + 1] || 'center'

  const entryAnim = animFor(style.entryAnimation ?? (style.wordAnimation ? undefined : 'pop'))
  const wordAnimMode = style.wordAnimation

  const box = (
    <span
      style={{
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
        padding: '4px 10px',
        borderRadius: 4,
        background: showBox ? boxColor : undefined,
        textShadow: shadow ? `${shadow}px ${shadow}px 0px ${shadowColor}` : undefined,
        WebkitTextStroke: outline ? `${Math.min(4, outline)}px ${outlineColor}` : undefined,
        whiteSpace: 'pre-wrap',
        animation: entryAnim,
      }}
    >
      {shown.length
        ? shown.map((w, i) => {
            const active = current >= w.start && current < w.end
            const activeColor = highlightBehavior && active ? highlight : undefined
            const notActiveColor = highlightBehavior && !active && inactiveColor !== color ? inactiveColor : undefined
            const wa = active && wordAnimMode ? animFor(wordAnimMode) : undefined
            return (
              <span
                key={i}
                className={active ? 'cue-word cue-word--active' : 'cue-word'}
                style={{
                  color: activeColor || notActiveColor,
                  animation: wa,
                }}
              >
                {applyCase(w.word, style.textCase)}
                {i < shown.length - 1 ? '\u00A0' : ''}
              </span>
            )
          })
        : cue.text}
    </span>
  )

  return (
    <div
      className={onClick ? 'absolute' : 'pointer-events-none absolute'}
      style={{
        left: `${px * 100}%`,
        top: `${py * 100}%`,
        transform: 'translate(-50%, -50%)',
        maxWidth: '92%',
        cursor: onClick ? 'pointer' : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation()
        onClick?.()
      }}
    >
      {box}
    </div>
  )
}

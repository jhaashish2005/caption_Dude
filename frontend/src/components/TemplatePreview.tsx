import { useEffect, useRef, useState } from 'react'
import type { CaptionTemplate } from '../types'
import StyledCaption from './StyledCaption'

interface Props {
  template: CaptionTemplate
  hovered?: boolean
}

// Duration (ms) of the short style demo played on hover.
const DURATION = 2600

export default function TemplatePreview({ template, hovered }: Props) {
  const { style, preview } = template
  const text = preview || 'Caption'
  const words = text.split(/\s+/).filter(Boolean).map((w, i) => ({
    word: w,
    start: i * 0.5,
    end: i * 0.5 + 0.5,
  }))

  const cue = { start: 0, end: words.length * 0.5, text, words }

  // Static resting position (first word active) when not hovered.
  const rest = words.length > 0 ? words[0].start + 0.15 : 0.15

  const [current, setCurrent] = useState(rest)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (!hovered) {
      setCurrent(rest)
      return
    }

    // Replay the caption: linearly sweep the timeline so each word appears
    // (with its word animation) and gets highlighted one after another.
    const totalUnits = words.length * 0.5
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / DURATION)
      const val = p * totalUnits + 0.05
      setCurrent(val)
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
      }
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [hovered, rest, words.length])

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
      <StyledCaption cue={cue} current={current} width={320} height={180} style={style} />
    </div>
  )
}

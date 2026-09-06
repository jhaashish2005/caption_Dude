import type { CaptionTemplate } from '../types'
import StyledCaption from './StyledCaption'

interface Props {
  template: CaptionTemplate
}

export default function TemplatePreview({ template }: Props) {
  const { style, preview } = template
  const text = preview || 'Caption'
  const words = text.split(/\s+/).filter(Boolean).map((w, i) => ({
    word: w,
    start: i * 0.5,
    end: i * 0.5 + 0.5,
  }))

  const cue = { start: 0, end: words.length * 0.5, text, words }

  const highlightIdx = Math.min(1, words.length - 1)
  const current = highlightIdx * 0.5 + 0.05

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <StyledCaption cue={cue} current={current} width={320} height={180} style={style} />
      <div className="pointer-events-none absolute inset-0 rounded-xl bg-gradient-to-t from-black/30 to-transparent" />
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CaptionTemplate } from '../types'
import CaptionTemplatePreview from './CaptionTemplatePreview'

const PREVIEW_VIDEO = '/preview.mp4'

interface Props {
  templates: CaptionTemplate[]
  onApply: (t: CaptionTemplate) => void
}

// Number of extra cards visible on each side of the center.
const SIDE_VISIBLE = 3
const CARD_W = 400
const CARD_H = 225
const GAP = 30

const EASE = 'cubic-bezier(0.34, 1.3, 0.4, 1)'
const DURATION = '650ms'

export default function CoverflowCarousel({ templates, onApply }: Props) {
  // `active` is the index (into templates) currently in the center.
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [appliedId, setAppliedId] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  const count = templates.length

  // Continuous auto-advance loop.
  useEffect(() => {
    if (paused || count < 2) return
    const t = window.setInterval(() => {
      setActive((a) => (a + 1) % count)
    }, 2800)
    timerRef.current = t
    return () => window.clearInterval(t)
  }, [paused, count])

  const advance = useCallback(
    (dir: 1 | -1) => {
      setActive((a) => (a + dir + count) % count)
    },
    [count],
  )

  const apply = (t: CaptionTemplate) => {
    setAppliedId(t.id)
    onApply(t)
    window.setTimeout(() => setAppliedId((cur) => (cur === t.id ? null : cur)), 1200)
  }

  // For each template compute its position relative to the center.
  const cards = useMemo(() => {
    return templates.map((t, i) => {
      // Shortest signed distance on the ring.
      let d = i - active
      const half = Math.floor(count / 2)
      if (d > half) d -= count
      if (d < -half) d += count
      return { t, i, d }
    })
  }, [templates, active, count])

  return (
    <div
      className="relative select-none overflow-hidden py-6"
      style={{ perspective: 1000 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Stage where the 3D cards circulate. */}
      <div
        className="pointer-events-none relative mx-auto"
        style={{ width: '100%', maxWidth: 1400, height: 460 }}
      >
        {cards
          .filter((c) => Math.abs(c.d) <= SIDE_VISIBLE)
          .map(({ t, i, d }) => {
            const absD = Math.abs(d)
            // Strong scaling falloff toward the edges.
            const scale = Math.max(0.55, 1 - absD * 0.18)
            const rotate = d * -22
            const x = d * (CARD_W * 0.58 + GAP)
            const z = -Math.abs(d) * 160
            const opacity = Math.max(0.25, 1 - absD * 0.22)
            const isCenter = d === 0

            return (
              <button
                key={i}
                onClick={() => (d === 0 ? apply(t) : setActive(i))}
                onFocus={() => setActive(i)}
                className="group absolute left-1/2 top-1/2 block focus-visible:outline-none"
                style={{
                  width: CARD_W,
                  height: CARD_H,
                  transform: isCenter
                    ? `translate(-50%, -50%)`
                    : `translate(-50%, -50%) translateX(${x}px) translateZ(${z}px) rotateY(${rotate}deg) scale(${scale})`,
                  transformStyle: 'preserve-3d',
                  transition: `transform ${DURATION} ${EASE}, opacity ${DURATION} ${EASE}, filter ${DURATION} ${EASE}, box-shadow ${DURATION} ${EASE}`,
                  opacity,
                  zIndex: isCenter ? 20 : 20 - absD * 5,
                  pointerEvents: 'auto',
                }}
                aria-label={`${t.name} — ${isCenter ? 'Apply' : 'bring to front'}`}
              >
                <div
                  className={`overflow-hidden rounded-2xl transition-shadow ${
                    isCenter
                      ? 'shadow-2xl shadow-accent-400/30 ring-2 ring-accent-400/40'
                      : 'shadow-lg ring-1 ring-black/10'
                  }`}
                  style={{ transformOrigin: 'center center', background: '#111' }}
                >
                  <CaptionTemplatePreview
                    template={t}
                    videoSrc={PREVIEW_VIDEO}
                    isActive={isCenter}
                    onActivate={() => setActive(i)}
                    onDeactivate={() => { /* center keeps focus */ }}
                  />
                  {appliedId === t.id && (
                    <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/80">
                      <span className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-emerald-700">✓ Applied</span>
                    </div>
                  )}
                </div>

                {/* Label */}
                <div className="mt-3 text-center">
                  <span
                    className={`inline-block max-w-full truncate transition-colors ${
                      isCenter
                        ? 'text-base font-semibold text-accent-400'
                        : 'text-sm font-medium text-[#666666] dark:text-[#888888]'
                    }`}
                  >
                    {t.name}
                  </span>
                </div>
              </button>
            )
          })}
      </div>

      {/* Controls */}
      <div className="mt-5 flex items-center justify-center gap-5">
        <button
          onClick={() => advance(-1)}
          aria-label="Previous template"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D0D0D0] text-[#666666] transition hover:border-accent-400 hover:text-accent-400 dark:border-[#333333] dark:text-[#888888] dark:hover:border-accent-400 dark:hover:text-accent-400"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>

        {/* Dots */}
        <div className="flex items-center gap-2">
          {templates.map((t, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              aria-label={`Go to ${t.name}`}
              className={`h-2.5 rounded-full transition-all ${DURATION} ${
                i === active ? 'w-8 bg-accent-400' : 'w-2.5 bg-[#D0D0D0] hover:bg-[#999999] dark:bg-[#333333] dark:hover:bg-[#555555]'
              }`}
            />
          ))}
        </div>

        <button
          onClick={() => advance(1)}
          aria-label="Next template"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D0D0D0] text-[#666666] transition hover:border-accent-400 hover:text-accent-400 dark:border-[#333333] dark:text-[#888888] dark:hover:border-accent-400 dark:hover:text-accent-400"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>

      {/* Hint */}
      <p className="ui-muted mt-4 text-center text-sm">
        Click the center template to apply it · side templates bring to front
      </p>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'

interface FaqItem {
  q: string
  a: string
}

interface FaqSectionProps {
  items: FaqItem[]
}

export default function FaqSection({ items }: FaqSectionProps) {
  const [active, setActive] = useState(0)
  const [visibleAnswer, setVisibleAnswer] = useState(items[0].a)
  const [fading, setFading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const select = (i: number) => {
    if (i === active) return
    setFading(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setActive(i)
      setVisibleAnswer(items[i].a)
      setFading(false)
    }, 150)
  }

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  return (
    <section id="faq" className="ui-section">
      <div className="ui-container">
        <p className="ui-kicker text-center">FAQ</p>
        <h2 className="mt-2 text-center ui-page-title">Everything you need to know.</h2>

        <div className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-[280px_1fr]">
          {/* ── Left: Questions ──────────────────────────────── */}
          <div className="flex flex-row flex-nowrap gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-auto lg:overflow-y-auto lg:gap-1.5 lg:max-h-[440px] lg:pb-0 lg:pr-1">
            {items.map((item, i) => (
              <button
                key={i}
                onClick={() => select(i)}
                className={`group flex shrink-0 items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm font-medium transition-all duration-200 lg:shrink ${
                  i === active
                    ? 'bg-accent-400/[0.08] text-accent-400 dark:bg-accent-400/[0.12] dark:text-accent-300'
                    : 'text-[#666666] hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white'
                }`}
              >
                {/* Active indicator dot */}
                <span
                  className={`hidden h-1.5 w-1.5 shrink-0 rounded-full transition-all duration-200 lg:block ${
                    i === active
                      ? 'bg-accent-400 scale-100'
                      : 'bg-[#D0D0D0] scale-75 group-hover:bg-[#BBBBBB] dark:bg-[#333333] dark:group-hover:bg-[#444444]'
                  }`}
                />
                {/* Horizontal number badge on mobile */}
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold lg:hidden ${
                  i === active
                    ? 'bg-accent-400 text-white'
                    : 'bg-[#F0F0F0] text-[#999999] dark:bg-[#1A1A1A] dark:text-[#666666]'
                }`}>
                  {i + 1}
                </span>
                <span className="line-clamp-2">{item.q}</span>
              </button>
            ))}
          </div>

          {/* ── Right: Answer ───────────────────────────────── */}
          <div className="relative min-h-[200px] lg:min-h-[280px]">
            {/* Card chrome – consistent with existing ui-card */}
            <div className="ui-card h-full p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-400/10 text-accent-400">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                </span>
                <span className="text-xs font-medium uppercase tracking-widest text-[#999999] dark:text-[#666666]">
                  Answer
                </span>
              </div>

              <div
                className={`transition-all duration-200 ease-out ${
                  fading ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'
                }`}
              >
                <p className="text-[15px] leading-relaxed text-[rgb(41,41,41)] dark:text-[#BBBBBB]">
                  {visibleAnswer}
                </p>
              </div>
            </div>

            {/* Subtle accent glow behind card */}
            <div className="pointer-events-none absolute -inset-4 -z-10 rounded-2xl bg-accent-400/[0.04] blur-2xl dark:bg-accent-400/[0.06]" />
          </div>
        </div>
      </div>
    </section>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { CaptionTemplate, Video } from './types'
import { langLabel, statusLabel } from './utils'
import VideoWorkspace from './components/VideoWorkspace'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import TemplateLibrary from './components/TemplateLibrary'
import FaqSection from './components/FaqSection'

export default function App() {
  const [videos, setVideos] = useState<Video[]>([])
  const [selected, setSelected] = useState<Video | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const templateInputRef = useRef<HTMLInputElement>(null)
  const [pendingTemplate, setPendingTemplate] = useState<CaptionTemplate | null>(null)
  const [showAllVideos, setShowAllVideos] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setVideos(await api.listVideos())
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])
  useEffect(() => {
    const t = setInterval(refresh, 2500)
    return () => clearInterval(t)
  }, [refresh])

  async function handleUpload(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      setUploading(true)
      setError(null)
      try {
        const v = await api.uploadVideo(file)
        await refresh()
        setSelected(v)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setUploading(false)
      }
    }
  }

  async function handleUploadWithTemplate(files: FileList | File[], template: CaptionTemplate | null) {
    setPendingTemplate(null)
    for (const file of Array.from(files)) {
      setUploading(true)
      setError(null)
      try {
        const v = await api.uploadVideo(file)
        if (template) {
          localStorage.setItem('pendingTemplate', JSON.stringify(template.style))
        } else {
          localStorage.removeItem('pendingTemplate')
        }
        await refresh()
        setSelected(v)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setUploading(false)
      }
    }
  }

  async function remove(video: Video) {
    await api.deleteVideo(video.id)
    if (selected?.id === video.id) setSelected(null)
    refresh()
  }

  const processingCount = videos.filter((v) => v.status === 'processing').length

  if (selected) {
    return (
      <VideoWorkspace
        video={selected}
        onBack={() => { setSelected(null); refresh() }}
        onUpdated={(v) => setSelected(v)}
      />
    )
  }

  return (
    <div className="min-h-screen">
      <Navbar
        videoCount={videos.length}
        processingCount={processingCount}
        onLogoClick={() => { setSelected(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
        libraryHref="#try"
      />

      <main className="relative z-10">
        {error && (
          <div className="ui-container">
            <div className="ui-alert ui-alert--error mt-6 flex items-center justify-between">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="ml-3 text-sm font-medium hover:opacity-70">Dismiss</button>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            HERO
        ═══════════════════════════════════════════════════════════════ */}
        <section className="relative overflow-hidden dot-grid">
          {/* Ambient green glow */}
          <div className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-accent-400/10 blur-[120px]" />

          <div className="ui-container relative pt-16 pb-20 sm:pt-24 sm:pb-28">
            <div className="mx-auto max-w-3xl text-center">
              <h1 className="text-4xl font-bold tracking-tight sm:text-6xl dark:text-white">
                Make Every
                <br />
                <span className="text-accent-400">Word Move.</span>
              </h1>
              <p className="ui-muted mx-auto mt-5 max-w-xl text-base leading-relaxed sm:text-lg">
                CaptionDude crafts word-level synced captions with professional
                templates and animations — then exports a styled video ready to post,
                all running locally on your machine.
              </p>

              {/* CTAs */}
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <a href="#try" className="ui-btn ui-btn--primary ui-btn--lg !px-6 !py-3 text-base">
                  Get started now
                </a>
                <a href="#templates" className="ui-btn ui-btn--secondary ui-btn--lg !px-6 !py-3 text-base">
                  Browse templates
                </a>
              </div>

              {/* Social proof */}
              <div className="mt-6 flex items-center justify-center gap-3">
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} className="h-4 w-4 text-accent-400" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>
                <span className="text-sm font-medium text-[rgb(41,41,41)] dark:text-white">4.9</span>
                <span className="text-sm text-[#999999]">Trusted by creators worldwide</span>
              </div>
            </div>

            {/* Language chips */}
            <div className="mx-auto mt-10 max-w-2xl">
              <p className="text-center text-xs font-medium uppercase tracking-widest text-[#999999] dark:text-[#666666]">Select your Language</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {LANGUAGES.map((lang, i) => (
                  <span
                    key={lang}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      i === 1
                        ? 'bg-accent-400 text-white'
                        : 'bg-[#F0F0F0] text-[#666666] dark:bg-[#1A1A1A] dark:text-[#888888]'
                    }`}
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>

            {/* Hero demo player */}
            <div className="mx-auto mt-14 max-w-4xl">
              <HeroDemo />
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════════
            TEMPLATES
        ═══════════════════════════════════════════════════════════════ */}
        <section id="templates" className="ui-section">
          <div className="ui-container">
            <div className="text-center">
              <p className="ui-kicker">Templates</p>
              <h2 className="mt-2 ui-page-title">All your Favourite Templates</h2>
              <p className="ui-muted mx-auto mt-2 max-w-lg">
                Dozens of fully customizable templates in all languages.
                One-click styles — every font, colour, layout and animation is fully editable.
              </p>
            </div>

            <div className="mt-8">
              <TemplateLibrary
                carousel
                onApply={(t) => {
                  setPendingTemplate(t)
                  templateInputRef.current?.click()
                }}
              />
            </div>

            <input
              ref={templateInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  handleUploadWithTemplate([file], pendingTemplate)
                  e.target.value = ''
                }
              }}
            />
          </div>
        </section>

        <div className="ui-container"><div className="gradient-divider" /></div>

        {/* ═══════════════════════════════════════════════════════════════
            FEATURES
        ═══════════════════════════════════════════════════════════════ */}
        <section id="features" className="ui-section">
          <div className="ui-container">
            <div className="text-center">
              <p className="ui-kicker">Features</p>
              <h2 className="mt-2 ui-page-title">Up to 97% Accuracy in major languages</h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="ui-card ui-card--hover p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-400/10 text-accent-400">
                    {f.icon}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-[rgb(41,41,41)] dark:text-white">{f.title}</h3>
                  <p className="ui-muted mt-2 text-sm leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="ui-container"><div className="gradient-divider" /></div>

        {/* ═══════════════════════════════════════════════════════════════
            TESTIMONIALS
        ═══════════════════════════════════════════════════════════════ */}
        <section id="testimonials" className="ui-section">
          <div className="ui-container">
            <p className="ui-kicker text-center">Testimonials</p>
            <h2 className="mt-2 text-center ui-page-title">Loved by Creators Across the World</h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {TESTIMONIALS.map((t) => (
                <figure key={t.name} className="ui-card flex flex-col p-6">
                  <div className="flex items-center gap-1 mb-3">
                    {[...Array(5)].map((_, i) => (
                      <svg key={i} className="h-3.5 w-3.5 text-accent-400" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    ))}
                  </div>
                  <blockquote className="flex-1 text-sm leading-relaxed text-[rgb(41,41,41)] dark:text-[#CCCCCC]">
                    "{t.quote}"
                  </blockquote>
                  <figcaption className="mt-5 flex items-center gap-3 border-t border-[#E5E5E2] pt-4 dark:border-[#2A2A2A]">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-400/10 text-xs font-bold text-accent-400">
                      {t.initials}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-[rgb(41,41,41)] dark:text-white">{t.name}</span>
                      <span className="block text-xs text-[#999999]">{t.role}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <div className="ui-container"><div className="gradient-divider" /></div>

        {/* ═══════════════════════════════════════════════════════════════
            WHY WE BUILT
        ═══════════════════════════════════════════════════════════════ */}
        <section id="why" className="ui-section">
          <div className="ui-container">
            <div className="mx-auto max-w-3xl">
              <p className="ui-kicker text-center">About</p>
              <h2 className="mt-2 text-center ui-page-title">Why we Built CaptionDude?</h2>
              <div className="mt-8 space-y-5 text-[15px] leading-relaxed text-[rgb(41,41,41)] dark:text-[#BBBBBB]">
                <p className="text-base font-medium text-[rgb(41,41,41)] dark:text-white">
                  CaptionDude was built out of frustration. Every time we made a video, captioning took the longest — every other tool was either cloud-only, painfully slow, or didn't support our languages properly.
                </p>
                <p>
                  We wanted something that runs locally on our machines, respects our privacy, and gives us word-level accuracy without waiting in a queue. So we built it ourselves. Starting in 2025, we combined whisper-based speech-to-text with a custom alignment engine and a full caption editor — all in one lightweight app.
                </p>
                <p>
                  After months of development, testing with real creators, and gathering feedback, we shipped CaptionDude. It supports 20+ languages including Hindi, Urdu, Tamil, Bengali, and English — with 14 pro-grade caption templates, one-click burn-in, and export in SRT, VTT, Markdown, DOCX, or a styled video ready to post.
                </p>
                <p>
                  Because CaptionDude is built by actual creators and editors, we're community-driven at heart. We're constantly developing and improving exactly to meet the needs of creators who don't want to depend on expensive cloud tools. Your videos stay on your machine. No subscriptions. No uploads. Just fast, accurate captions — built for you.
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="ui-container"><div className="gradient-divider" /></div>

        <FaqSection items={FAQ} />

        <div className="ui-container"><div className="gradient-divider" /></div>

        {/* ═══════════════════════════════════════════════════════════════
            TRY IT NOW
        ═══════════════════════════════════════════════════════════════ */}
        <section id="try" className="ui-section pb-20">
          <div className="ui-container">
            <div className="text-center">
              <p className="ui-kicker">Get started</p>
              <h2 className="mt-2 ui-page-title">Try it now</h2>
              <p className="ui-muted mx-auto mt-2 max-w-lg">
                Upload a video and see your first captions in seconds.
                It runs locally, so nothing ever leaves your machine.
              </p>
            </div>

            <div className="mt-8 mx-auto max-w-2xl">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault(); setDragOver(false)
                  if (e.dataTransfer.files?.length) handleUpload(e.dataTransfer.files)
                }}
                className={`ui-card relative cursor-pointer overflow-hidden border-dashed p-12 text-center transition ${
                  dragOver
                    ? 'border-accent-400 bg-accent-400/5 dark:border-accent-400 dark:bg-accent-400/5'
                    : 'border-[#D0D0D0] hover:border-accent-400/50 hover:bg-accent-400/5 dark:border-[#333333] dark:hover:border-accent-400/30 dark:hover:bg-accent-400/5'
                }`}
              >
                <input
                  id="file-input"
                  type="file"
                  accept="video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => { if (e.target.files?.length) handleUpload(e.target.files) }}
                />
                <label htmlFor="file-input" className="flex cursor-pointer flex-col items-center gap-5">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-400/10 text-accent-400">
                    <UploadIcon className="h-6 w-6" />
                  </span>
                  <div>
                    <span className="block text-base font-semibold text-[rgb(41,41,41)] dark:text-white">
                      {uploading ? 'Uploading...' : 'Drop a video here or click to browse'}
                    </span>
                    <span className="ui-muted mt-1 block text-sm">
                      MP4, MKV, MOV, WebM and more
                    </span>
                  </div>
                  <span className="ui-btn ui-btn--secondary">
                    {uploading ? 'Uploading...' : 'Choose video'}
                  </span>
                </label>
              </div>
            </div>

            {/* Video library */}
            {videos.length > 0 && (
              <section className="mt-12">
                <div className="flex items-end justify-between">
                  <h2 className="ui-section-title">Your videos</h2>
                  <span className="ui-muted text-xs">{videos.length} total</span>
                </div>
                <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {(showAllVideos ? videos : videos.slice(0, 4)).map((v) => (
                    <li key={v.id} className="ui-card ui-card--hover group overflow-hidden p-0">
                      <button onClick={() => setSelected(v)} className="block w-full text-left">
                        <div className="relative aspect-video w-full bg-[#111111]">
                          {v.thumbnail_url ? (
                            <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#444444]">
                              <FilmIcon className="h-10 w-10 opacity-40" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                          <div className="absolute left-2 top-2 flex items-center gap-1.5">
                            {v.is_burned && (
                              <span className="ui-badge bg-[#111111]/90 text-white backdrop-blur">
                                Burned
                              </span>
                            )}
                            <span className={`ui-badge backdrop-blur ${
                              v.status === 'error'
                                ? 'bg-red-600/90 text-white'
                                : v.status === 'ready' || v.status === 'transcribed'
                                  ? 'bg-accent-400/90 text-white'
                                  : v.status === 'processing'
                                    ? 'bg-amber-500/90 text-white'
                                    : 'bg-[#333333]/90 text-white'
                            }`}>
                              {statusLabel(v.status)}
                            </span>
                          </div>
                          {v.duration ? (
                            <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white tabular-nums">
                              {formatDur(v.duration)}
                            </span>
                          ) : null}
                        </div>
                        <div className="px-3.5 py-3">
                          <p className="truncate text-sm font-medium text-[rgb(41,41,41)] dark:text-white">{v.original_name}</p>
                          <p className="ui-muted mt-0.5 text-xs">
                            {langLabel(v.language)} · {v.original_name.split('.').pop()?.toUpperCase() || 'video'}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center justify-between border-t border-[#E5E5E2] px-3.5 py-2 dark:border-[#2A2A2A]">
                        <span className="text-xs font-medium text-accent-400">{v.is_burned ? 'Open video' : 'Open editor'}</span>
                        <button onClick={() => remove(v)} className="ui-btn ui-btn--ghost ui-btn--sm !px-1.5 !py-1 text-xs text-[#999999] hover:text-red-600 dark:hover:text-red-400">
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                {videos.length > 4 && (
                  <div className="mt-6 flex justify-center">
                    <button
                      onClick={() => setShowAllVideos((o) => !o)}
                      className="ui-btn ui-btn--secondary ui-btn--md"
                    >
                      {showAllVideos ? 'Show less' : `Show all (${videos.length})`}
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   HERO DEMO PLAYER
═══════════════════════════════════════════════════════════════════════ */

const SCRIPT = [
  { text: 'Auto-synced captions', dur: 1.6 },
  { text: 'for every video you make', dur: 1.8 },
  { text: 'Speak Hindi. Export English.', dur: 1.8 },
  { text: 'One click. Perfect subtitles.', dur: 2.0 },
]
const DEMO_TOTAL = SCRIPT.reduce((a, s) => a + s.dur, 0)

function locate(now: number): { phrase: number; word: number } {
  let t = 0
  for (let p = 0; p < SCRIPT.length; p++) {
    const words = SCRIPT[p].text.split(' ')
    if (now < t + SCRIPT[p].dur) {
      const wi = Math.min(words.length - 1, Math.floor((now - t) / (SCRIPT[p].dur / words.length)))
      return { phrase: p, word: wi }
    }
    t += SCRIPT[p].dur
  }
  return { phrase: SCRIPT.length - 1, word: SCRIPT[SCRIPT.length - 1].text.split(' ').length - 1 }
}

function HeroDemo() {
  const [now, setNow] = useState(0)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => {
      setNow((n) => {
        const next = n + 0.1
        return next >= DEMO_TOTAL ? 0 : next
      })
    }, 100)
    return () => window.clearInterval(id)
  }, [playing])

  const { phrase, word } = locate(now)
  const phaseWords = SCRIPT[phrase].text.split(' ')
  const pct = Math.min(100, (now / DEMO_TOTAL) * 100)
  const t = Math.floor(now)

  return (
    <div className="ui-card overflow-hidden p-0 shadow-xl dark:shadow-glow">
      <div className="relative aspect-video w-full overflow-hidden bg-[#111111]">
        {/* decorative watermark */}
        <div className="absolute inset-0 flex items-center justify-center">
          <FilmIcon className="h-28 w-28 opacity-[0.04]" />
        </div>

        {/* top overlay chips */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between">
          <span className="ui-badge bg-[#111111]/80 text-white backdrop-blur">Hindi → English</span>
          <span className="ui-badge bg-[#111111]/80 text-white backdrop-blur">1080p</span>
        </div>

        {/* progress line */}
        <div className="absolute inset-x-0 top-0 h-0.5 bg-white/10">
          <div className="h-full bg-accent-400 transition-[width] duration-100" style={{ width: `${pct}%` }} />
        </div>

        {/* karaoke caption */}
        <div className="absolute inset-x-0 bottom-14 flex items-end justify-center px-6 pb-2">
          <p className="text-center text-lg font-bold leading-snug sm:text-xl" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.95), 0 0 5px rgba(0,0,0,0.85)' }}>
            {phaseWords.map((w, i) => {
              const color = i < word ? 'text-white' : i === word ? 'text-[#ffb6a6]' : 'text-white/35'
              return (
                <span key={i} className={color}>
                  {w}{' '}
                </span>
              )
            })}
          </p>
        </div>

        {/* control bar */}
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 border-t border-white/10 bg-[#111111]/70 px-4 py-2.5 backdrop-blur">
          <button
            onClick={() => setPlaying((p) => !p)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-400 text-white transition hover:bg-accent-500"
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing
              ? <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="4" width="5" height="16" rx="1"/></svg>
              : <svg className="ml-0.5 h-3 w-3" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>}
          </button>
          <span className="font-mono text-[11px] tabular-nums text-[#888888]">0:{String(t).padStart(2, '0')} / 0:{String(Math.floor(DEMO_TOTAL)).padStart(2, '0')}</span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-accent-400" style={{ width: `${pct}%` }} />
          </div>
          <VolumeIcon className="h-4 w-4 text-[#888888]" />
          <span className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] font-medium text-[#CCCCCC]">CC</span>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   DATA
═══════════════════════════════════════════════════════════════════════ */

const LANGUAGES = [
  'Hindi', 'English', 'Urdu', 'Tamil', 'Bengali', 'Punjabi',
  'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Sindhi',
]

const FEATURES = [
  {
    icon: <MicIcon />,
    title: 'Word-level accurate transcription',
    desc: 'Speech-to-text tuned for 20+ languages with every word timestamped — edits and styling stay frame-accurate.',
  },
  {
    icon: <PaletteIcon />,
    title: '14+ pro caption templates',
    desc: 'One-click styles for every vibe — Mr Beast, Alex Hormozi, Iman Gadzhi and more. Fully customizable.',
  },
  {
    icon: <GlobeIcon />,
    title: '20+ languages supported',
    desc: 'Hindi, Urdu, Tamil, Bengali, English, Punjabi, Telugu, Marathi and more — auto-detect or pick manually.',
  },
  {
    icon: <DownloadIcon />,
    title: 'Export anywhere',
    desc: 'SRT, VTT, Markdown, DOCX, plain text or a burned-in MP4 — ready to post on any platform.',
  },
  {
    icon: <EnhanceIcon />,
    title: 'Audio enhancement',
    desc: 'AI noise removal — traffic, crowds, hiss and background noise cleaned in seconds.',
  },
  {
    icon: <TranslateIcon />,
    title: 'Translate to English',
    desc: 'Take any Hindi or regional caption track and ship an English subtitle one in one click.',
  },
]

const TESTIMONIALS = [
  {
    quote: 'The word-level sync is spot on. I loaded a 40-minute talk and only had to fix a handful of words before burning it straight into the upload.',
    name: 'Aisha Khan', role: 'YouTube creator', initials: 'AK',
  },
  {
    quote: "If you're an editor or creator, this software is your only solution. It's got all the trendy captioning styles like Mr Beast, Iman Gadzhi, and Alex Hormozi just one click away.",
    name: 'Rohan Mehta', role: 'Course creator', initials: 'RM',
  },
  {
    quote: 'Clean SRT export, sane defaults, and a style editor that doesn\'t fight me. The fact that it runs locally and keeps my videos private is a game changer.',
    name: 'Priya Menon', role: 'Video editor', initials: 'PM',
  },
]

const FAQ = [
  {
    q: 'What is Caption Dude?',
    a: 'CaptionDude is a local-first captioning app that generates word-level synced subtitles for your videos. It combines Whisper-based speech-to-text with a full caption editor and 14+ pro-grade templates — all running on your machine with zero cloud dependency.',
  },
  {
    q: 'How does automatic captioning work?',
    a: 'When you upload a video, CaptionDude runs a Whisper speech-to-text model locally on your hardware to transcribe the audio. It then aligns every word to its exact timestamp using a custom alignment engine, giving you frame-accurate, word-level captions without sending anything to the cloud.',
  },
  {
    q: 'Can I customize my captions?',
    a: 'Absolutely. Every caption is fully editable — you can change text, adjust word-level timing, tweak font, size, colour, position, shadow, animation style, and more. The style editor gives you granular control over every visual aspect of your captions.',
  },
  {
    q: 'Can I use different caption styles and templates?',
    a: 'Yes. CaptionDude ships with 14+ one-click templates inspired by popular creators like Mr Beast, Alex Hormozi, and Iman Gadzhi. Each template is fully customisable — fonts, colours, animation, layout — or you can build your own from scratch and save it.',
  },
  {
    q: 'Can I manually edit my captions?',
    a: 'Yes. The built-in editor lets you edit text per-cue, adjust timestamps with nudge and reflow controls, and fine-tune word-level timing. There\'s also undo, redo, and autosave so you never lose your work.',
  },
  {
    q: 'Does Caption Dude support different languages?',
    a: 'CaptionDude supports 20+ languages including Hindi, English, Urdu, Tamil, Bengali, Punjabi, Telugu, Marathi, Gujarati, Kannada, Malayalam, and Sindhi. You can auto-detect the language or choose it manually before transcription.',
  },
  {
    q: 'Can I download my final captioned video?',
    a: 'Yes. You can export your video with burned-in captions as a ready-to-post MP4, or download subtitle files in SRT, WebVTT, plain text, Markdown, or DOCX format — whatever fits your workflow.',
  },
  {
    q: 'Is my uploaded video private?',
    a: 'Completely. CaptionDude runs entirely on your local machine — nothing is uploaded to any server. Your video files stay on your hardware at all times, with no accounts, no subscriptions, and no cloud processing involved.',
  },
]

/* ═══════════════════════════════════════════════════════════════════════
   HELPERS & ICONS
═══════════════════════════════════════════════════════════════════════ */

function formatDur(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function FilmIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? 'h-5 w-5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
      <line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" />
      <line x1="17" y1="17" x2="22" y2="17" /><line x1="17" y1="7" x2="22" y2="7" />
    </svg>
  )
}
function UploadIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 5 17 10" /><line x1="12" y1="5" x2="12" y2="15" /></svg>
}
function VolumeIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
}
function MicIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-5 w-5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
}
function PaletteIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-5 w-5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-1a3 3 0 0 1 3-3h2a3 3 0 0 0 3-3 10 10 0 0 0-10-10Z"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1" fill="currentColor"/></svg>
}
function GlobeIcon() {
  return <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
}
function DownloadIcon() {
  return <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
}
function EnhanceIcon() {
  return <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>
}
function TranslateIcon() {
  return <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2v3"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>
}

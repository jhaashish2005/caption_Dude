import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { CaptionTemplate, Video } from './types'
import { langLabel, statusLabel } from './utils'
import VideoWorkspace from './components/VideoWorkspace'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import TemplateLibrary from './components/TemplateLibrary'

export default function App() {
  const [videos, setVideos] = useState<Video[]>([])
  const [selected, setSelected] = useState<Video | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const templateInputRef = useRef<HTMLInputElement>(null)
  const [pendingTemplate, setPendingTemplate] = useState<CaptionTemplate | null>(null)

  const refresh = useCallback(async () => {
    try {
      setVideos(await api.listVideos())
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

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

  // Upload a video and immediately apply the chosen template style
  async function handleUploadWithTemplate(files: FileList | File[], template: CaptionTemplate | null) {
    setPendingTemplate(null)
    for (const file of Array.from(files)) {
      setUploading(true)
      setError(null)
      try {
        const v = await api.uploadVideo(file)
        if (template) {
          // Remember the full template config so the workspace applies it automatically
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

  const readyCount = videos.filter((v) => v.status === 'ready' || v.status === 'transcribed').length
  const processingCount = videos.filter((v) => v.status === 'processing').length

  if (selected) {
    return (
      <VideoWorkspace
        video={selected}
        onBack={() => {
          setSelected(null)
          refresh()
        }}
        onUpdated={(v) => setSelected(v)}
      />
    )
  }
  return (
    <div className="relative min-h-screen">
      <GradientBg />
      <Navbar videoCount={videos.length} processingCount={processingCount} onLogoClick={() => setSelected(null)} />

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-3 font-medium hover:opacity-70">✕</button>
          </div>
        )}

        {/* Hero */}
        <section className="mb-10 rounded-3xl border border-slate-200 bg-white/60 p-8 text-center shadow-sm backdrop-blur sm:p-12 dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-600 dark:text-violet-300">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
            Auto-synced AI captions
          </span>
          <h1 className="mt-5 text-3xl font-black tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            Captions that{' '}
            <span className="bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-500 bg-clip-text text-transparent dark:from-violet-400 dark:via-fuchsia-400 dark:to-amber-300">
              sync themselves
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-slate-500 sm:text-base dark:text-slate-400">
            Upload any video. We extract the audio, transcribe it, and build perfectly
            timed captions — then apply 14+ pro caption templates or craft your own.
          </p>

          <Stats ready={readyCount} total={videos.length} />
        </section>

        {/* Upload */}
        <section id="upload">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              if (e.dataTransfer.files?.length) handleUpload(e.dataTransfer.files)
            }}
            className={`relative flex cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl border-2 border-dashed px-6 py-16 text-center transition sm:py-20 ${
              dragOver
                ? 'border-violet-400 bg-violet-100/50 dark:bg-violet-600/10'
                : 'border-slate-300 bg-white/40 hover:border-violet-400/70 hover:bg-violet-50/40 dark:border-white/15 dark:bg-white/[0.02] dark:hover:bg-white/[0.04]'
            }`}
          >
            <input
              id="file-input"
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleUpload(e.target.files)
              }}
            />
            <label htmlFor="file-input" className="flex cursor-pointer flex-col items-center gap-4">
              <span className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-3xl shadow-xl shadow-violet-500/40 transition dark:shadow-violet-900/40 ${dragOver ? 'scale-110' : ''}`}>
                🎬
              </span>
              <span>
                <span className="block text-lg font-semibold text-slate-900 dark:text-white">
                  {uploading ? 'Uploading…' : 'Drop a video here, or click to browse'}
                </span>
                <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
                  MP4, MKV, MOV, WebM & more · You can upload several at once
                </span>
              </span>
              <span className="mt-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-sm font-medium text-white shadow-lg shadow-violet-600/30 transition hover:from-violet-500 hover:to-fuchsia-500 hover:brightness-110">
                {uploading ? 'Uploading…' : 'Choose video'}
              </span>
            </label>
          </div>
        </section>

        {/* Video list */}
        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Your videos</h2>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {videos.length === 0 ? 'No videos yet' : `${videos.length} total`}
            </span>
          </div>

          {videos.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white/50 p-14 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-500">
              No videos here yet. Upload one above to get started.
            </div>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((v) => (
                <li
                  key={v.id}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white/70 shadow-sm transition hover:-translate-y-1 hover:border-violet-400/60 hover:shadow-xl hover:shadow-violet-500/10 dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none dark:hover:border-violet-400/50 dark:hover:shadow-2xl dark:hover:shadow-violet-900/20"
                >
                  <button onClick={() => setSelected(v)} className="block w-full text-left">
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {v.thumbnail_url ? (
                        <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-4xl">🎞️</div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      <div className="absolute left-2 top-2 flex items-center gap-1.5">
                        {v.is_burned && (
                          <span className="rounded-full bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white shadow backdrop-blur">
                            Burned
                          </span>
                        )}
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur ${
                          v.status === 'error'
                            ? 'bg-red-600 text-white'
                            : v.status === 'ready' || v.status === 'transcribed'
                              ? 'bg-emerald-600 text-white'
                              : v.status === 'processing'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-700 text-white'
                        }`}>
                          {statusLabel(v.status)}
                        </span>
                      </div>
                      {v.duration ? (
                        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white">
                          {formatDur(v.duration)}
                        </span>
                      ) : null}
                    </div>
                    <div className="px-4 py-3">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{v.original_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {langLabel(v.language)} · {v.original_name.split('.').pop()?.toUpperCase() || 'video'}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 dark:border-white/10">
                    <span className="text-xs font-medium text-violet-600 dark:text-violet-300">{v.is_burned ? 'Open video →' : 'Open editor →'}</span>
                    <button onClick={() => remove(v)} className="text-xs text-slate-500 transition hover:text-red-500 dark:hover:text-red-400">
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Templates Showcase */}
        <section id="templates" className="mt-16">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-600 dark:text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              14+ Pro Templates
            </span>
            <h2 className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
              All your favourite{' '}
              <span className="bg-gradient-to-r from-amber-500 via-orange-500 to-fuchsia-500 bg-clip-text text-transparent dark:from-amber-300 dark:via-orange-400 dark:to-fuchsia-400">
                caption styles
              </span>
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm text-slate-500 dark:text-slate-400">
              One-click template configurations — every font, colour, layout, word behaviour and animation is fully editable.
            </p>
          </div>

          <div className="mt-8">
            <TemplateLibrary
              onApply={(t) => {
                setPendingTemplate(t)
                templateInputRef.current?.click()
              }}
            />
          </div>

          {/* Hidden file input triggered by "Apply" on a template card */}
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
        </section>

        {/* Features */}
        <section id="features" className="mt-16">
          <h2 className="mb-6 text-center text-2xl font-bold text-slate-900 dark:text-white">Features</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border border-slate-200 bg-white/60 p-5 transition hover:-translate-y-1 hover:border-violet-400/50 dark:border-white/10 dark:bg-white/[0.03]">
                <span className="text-2xl">{f.icon}</span>
                <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">{f.title}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mt-16">
          <h2 className="mb-6 text-center text-2xl font-bold text-slate-900 dark:text-white">How it works</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="rounded-2xl border border-slate-200 bg-white/60 p-6 dark:border-white/10 dark:bg-white/[0.03]">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-600 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">{s.title}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

function GradientBg() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden dark:opacity-100">
      <div className="absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-violet-300/40 blur-3xl dark:bg-violet-600/20" />
      <div className="absolute right-0 top-40 h-80 w-80 rounded-full bg-fuchsia-300/30 blur-3xl dark:bg-fuchsia-600/10" />
      <div className="absolute bottom-0 left-0 h-80 w-80 rounded-full bg-violet-300/30 blur-3xl dark:bg-violet-700/10" />
    </div>
  )
}

function Stats({ ready, total }: { ready: number; total: number }) {
  return (
    <div className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3">
      <Stat label="Total" value={String(total)} />
      <Stat label="Ready" value={String(ready)} />
      <Stat label="Languages" value="5+" />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white/60 px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="text-xl font-bold text-slate-900 dark:text-white">{value}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  )
}

function formatDur(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

const FEATURES = [
  { icon: '🎙️', title: 'Auto-transcribe', desc: 'Speech to text from any video with word-level timing.' },
  { icon: '🗣️', title: 'Multi-language', desc: 'English, Hindi & more — pick or auto-detect the language.' },
  { icon: '✏️', title: 'Full editor', desc: 'Edit text & timings, nudge cues, jump to any line.' },
  { icon: '🎨', title: 'Styled burn-in', desc: 'Bake captions into the video with fonts, colors & sizes.' },
  { icon: '⚡', title: '14+ Templates', desc: 'One-click caption templates for every style — plus your own custom templates.' },
  { icon: '🌍', title: 'Desi languages', desc: 'Hindi, Urdu, Punjabi, Tamil, Bengali and 15+ more South Asian languages.' },
  { icon: '📥', title: 'Export anywhere', desc: 'Download as SRT, VTT, .txt, .md, .docx or burned-in video.' },
  { icon: '🔇', title: 'Audio enhance', desc: 'AI-powered noise removal — traffic, crowds, hiss cleaned in seconds.' },
]

const STEPS = [
  { title: 'Upload', desc: 'Drop your video — we handle MP4, MOV, MKV & more.' },
  { title: 'Generate', desc: 'AI extracts audio and transcribes it with exact timing.' },
  { title: 'Export', desc: 'Edit, style, then export SRT, VTT or a burned-in video.' },
]

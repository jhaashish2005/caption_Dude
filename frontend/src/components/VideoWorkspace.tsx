import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import type { Cue, Video } from '../types'
import { formatTime, langLabel, LANGUAGES } from '../utils'
import Editor from './Editor'
import StylePanel from './StylePanel'
import TemplateLibrary from './TemplateLibrary'
import StyledCaption from './StyledCaption'
import Navbar from './Navbar'
import type { BurnStyle } from '../types'

interface Props {
  video: Video
  onBack: () => void
  onUpdated: (v: Video) => void
}

type Tab = 'preview' | 'edit' | 'import'

export default function VideoWorkspace({ video, onBack, onUpdated }: Props) {
  const [cues, setCues] = useState<Cue[]>([])
  const [hasCues, setHasCues] = useState(false)
  const [activeCue, setActiveCue] = useState<Cue | null>(null)
  const [current, setCurrent] = useState(0)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('preview')
  const [burnedUrl, setBurnedUrl] = useState<string | null>(null)
  const [lang, setLang] = useState<string>('auto')
  const [enhance, setEnhance] = useState<string>('none')
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false)
  const [burningTemplateId, setBurningTemplateId] = useState<string | null>(null)
  const [translating, setTranslating] = useState(false)
  const [addEmojiEnabled, setAddEmojiEnabled] = useState(true)
  const [emojiBusy, setEmojiBusy] = useState(false)
  const [autoStyle, setAutoStyle] = useState<BurnStyle | null>(() => {
    try {
      const raw = localStorage.getItem('pendingTemplate')
      if (raw) {
        localStorage.removeItem('pendingTemplate')
        return JSON.parse(raw) as BurnStyle
      }
    } catch {
      /* ignore */
    }
    return null
  })

  const styleKey = `captionStyle:${video.id}`
  const [style, setStyle] = useState<BurnStyle>(() => {
    try {
      const raw = localStorage.getItem(styleKey)
      if (raw) {
        const parsed = JSON.parse(raw) as BurnStyle
        if (parsed && typeof parsed === 'object') return parsed
      }
    } catch {
      /* ignore */
    }
    return { ...DEFAULT_STYLE }
  })
  const [showStylePanel, setShowStylePanel] = useState(false)

  const updateStyle = (patch: Partial<BurnStyle>) => {
    setStyle((s) => {
      const next = { ...s, ...patch }
      try {
        localStorage.setItem(styleKey, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const videoRef = useRef<HTMLVideoElement>(null)
  const pollBurnRef = useRef<number | null>(null)

  const loadCues = useCallback(async () => {
    try {
      const r = await api.getCaptions(video.id)
      setCues(r.cues)
      setHasCues(r.cues.length > 0)
    } catch {
      setCues([])
      setHasCues(false)
    }
  }, [video.id])

  useEffect(() => {
    loadCues()
  }, [loadCues])

  // Once transcription finishes (status -> ready), captions are finally
  // available, so (re)load them. This lets the auto-burn effect below fire
  // for a freshly uploaded video chosen with a template on the landing page.
  useEffect(() => {
    if (video.status === 'ready') loadCues()
  }, [video.status, loadCues])

  // If a template was chosen before upload, auto-burn with the selected style
  useEffect(() => {
    if (autoStyle && hasCues && video.status === 'ready') {
      runBurn(autoStyle)
      setAutoStyle(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCues, video.status])

  const refreshStatus = useCallback(async () => {
    const v = await api.getVideo(video.id)
    onUpdated(v)
  }, [video.id, onUpdated])

  useEffect(() => {
    const t = setInterval(refreshStatus, 2500)
    return () => clearInterval(t)
  }, [refreshStatus])

  // find active cue by current time
  const matched = useMemo(() => {
    const t = current
    return cues.find((c) => t >= c.start && t < c.end) || null
  }, [cues, current])

  useEffect(() => setActiveCue(matched), [matched])

  function runTranscribe() {
    setLoading(true)
    setMessage('Starting transcription…')
    api
      .transcribe(video.id, lang === 'auto' ? undefined : lang, enhance === 'none' ? undefined : enhance, addEmojiEnabled)
      .then(async () => {
        setMessage('Transcription started. Waiting for results…')
        await refreshStatus()
        // poll until ready
        pollReady()
      })
      .catch((e) => {
        setMessage(`Error: ${(e as Error).message}`)
        setLoading(false)
      })
  }

  function pollReady() {
    const t = setInterval(async () => {
      try {
        const v = await api.getVideo(video.id)
        onUpdated(v)
        if (v.status === 'ready') {
          clearInterval(t)
          setLoading(false)
          setMessage(null)
          await loadCues()
        } else if (v.status === 'error') {
          clearInterval(t)
          setLoading(false)
          setMessage(`Error: ${v.error || 'unknown'}`)
        }
      } catch {
        clearInterval(t)
        setLoading(false)
      }
    }, 1500)
  }

  function onSavemake(cues: Cue[]) {
    return api.saveCaptions(video.id, cues)
  }

  const isProcessing = video.status === 'processing'

  function runBurn(style?: BurnStyle) {
    setBurningTemplateId(null)
    setShowTemplateLibrary(false)
    setMessage('Burning captions into video…')
    api
      .burn(video.id, style)
      .then((r) => {
        refreshStatus()
        // poll for burn completion by checking burned endpoint
        if (pollBurnRef.current) window.clearInterval(pollBurnRef.current)
        // Derive the unique output filename from the backend burn_url
        const parsed = new URL(r.burn_url, window.location.origin)
        const fileName = parsed.searchParams.get('file') || ''
        const pollUrl = `/api/videos/${video.id}/burn-status?file=${encodeURIComponent(fileName)}`
        const downloadUrl = `/api/videos/${video.id}/burned?file=${encodeURIComponent(fileName)}`
        pollBurnRef.current = window.setInterval(async () => {
          try {
            const res = await fetch(pollUrl)
            const body: { ready: boolean } = await res.json()
            if (body.ready) {
              window.clearInterval(pollBurnRef.current!)
              setBurnedUrl(downloadUrl)
              setMessage('Burned video ready!')
            }
          } catch {
            /* keep polling */
          }
        }, 2000)
      })
      .catch((e) => setMessage(`Error: ${(e as Error).message}`))
  }

  function exportFile(fmt: 'srt' | 'vtt' | 'txt' | 'md' | 'docx') {
    window.location.href = `/api/videos/${video.id}/captions/export?fmt=${fmt}`
  }

  async function runEmojis(add: boolean) {
    setEmojiBusy(true)
    setMessage(add ? 'Adding emojis to captions…' : 'Removing emojis from captions…')
    try {
      const r = add
        ? await api.addEmojis(video.id)
        : await api.removeEmojis(video.id)
      setCues(r.cues)
      setHasCues(r.cues.length > 0)
      setMessage(add ? 'Emojis added ✓' : 'Emojis removed')
      setTimeout(() => setMessage(null), 2000)
    } catch (e) {
      setMessage(`Error: ${(e as Error).message}`)
    } finally {
      setEmojiBusy(false)
    }
  }

  function runTranslate() {
    setTranslating(true)
    setMessage('Translating captions to English…')
    api
      .translate(video.id, 'en', video.language ?? undefined)
      .then(async (r) => {
        setCues(r.cues)
        setHasCues(r.cues.length > 0)
        setMessage('Translation complete.')
        setTimeout(() => setMessage(null), 2000)
      })
      .catch((e) => setMessage(`Translation failed: ${(e as Error).message}`))
      .finally(() => setTranslating(false))
  }

  const progressLabel = video.stage ? video.stage.replace('_', ' ') : ''

  return (
    <div className="relative min-h-screen">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-32 left-1/2 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="absolute right-0 top-40 h-80 w-80 rounded-full bg-fuchsia-600/10 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-80 w-80 rounded-full bg-violet-700/10 blur-3xl" />
      </div>
      <Navbar videoCount={0} processingCount={0} onLogoClick={onBack} />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{video.original_name}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {statusBadge(video.status)}
                {video.language ? ` · ${langLabel(video.language)}` : ''}
                {video.duration ? ` · ${Math.round(video.duration)}s` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!hasCues && !isProcessing && video.status !== 'error' && (
              <div className="flex items-center gap-2">
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value)}
                  disabled={loading}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  title="Caption language"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.name}</option>
                  ))}
                </select>
                <select
                  value={enhance}
                  onChange={(e) => setEnhance(e.target.value)}
                  disabled={loading}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  title="Audio noise reduction"
                >
                  <option value="none">No noise removal</option>
                  <option value="light">Enhance (light)</option>
                  <option value="medium">Enhance (medium)</option>
                  <option value="strong">Enhance (strong)</option>
                </select>
                <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={addEmojiEnabled}
                    onChange={(e) => setAddEmojiEnabled(e.target.checked)}
                    disabled={loading}
                    className="h-4 w-4 accent-violet-600 disabled:opacity-50"
                  />
                  Auto-emoji
                </label>
                <button
                  onClick={runTranscribe}
                  disabled={loading}
                  className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-fuchsia-500 hover:brightness-110 disabled:opacity-50"
                >
                  {loading ? 'Starting…' : 'Auto-generate captions'}
                </button>
              </div>
            )}
            {isProcessing && (
              <span className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-300">
                <Spinner /> {progressLabel}…
              </span>
            )}
          </div>
        </div>
      </div>

      {message && (
        <div className="border-b border-violet-200 bg-violet-100/60 px-6 py-2 text-sm text-violet-700 dark:border-white/10 dark:bg-violet-950/40 dark:text-violet-200">
          {message}
        </div>
      )}

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          <div className="flex gap-1 rounded-xl border border-slate-200 bg-white/60 p-1 dark:border-white/10 dark:bg-white/[0.03]">
            {(['preview', 'edit', 'import'] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-4 py-2 text-sm font-medium capitalize transition ${
                  tab === t
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow'
                    : 'text-slate-500 hover:text-violet-600 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {t === 'import' ? 'Import / Align' : t}
              </button>
            ))}
          </div>
          {hasCues && (
            <div className="flex items-center gap-2">
              <button
                onClick={runTranslate}
                disabled={translating}
                className="rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm text-sky-700 transition hover:border-sky-400/60 hover:text-sky-800 disabled:opacity-50 dark:border-sky-800 dark:bg-white/[0.03] dark:text-sky-300 dark:hover:text-sky-200"
                title="Translate captions to English"
              >
                {translating ? 'Translating…' : 'Translate to EN'}
              </button>
              <button
                onClick={() => exportFile('srt')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-violet-400/60 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:text-white"
              >
                Export SRT
              </button>
              <button
                onClick={() => exportFile('vtt')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-violet-400/60 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:text-white"
              >
                Export VTT
              </button>
              <span className="mx-0.5 text-slate-300 dark:text-slate-600">&middot;</span>
              <button
                onClick={() => exportFile('txt')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-violet-400/60 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:text-white"
                title="Download transcript as plain text"
              >
                Transcript .txt
              </button>
              <button
                onClick={() => exportFile('md')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-violet-400/60 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:text-white"
                title="Download transcript as Markdown"
              >
                .md
              </button>
              <button
                onClick={() => exportFile('docx')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-violet-400/60 hover:text-violet-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:text-white"
                title="Download transcript as Word document"
              >
                .docx
              </button>
              <button
                onClick={() => runEmojis(true)}
                disabled={emojiBusy}
                className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-amber-700 transition hover:border-amber-400/70 hover:text-amber-800 disabled:opacity-50 dark:border-amber-800 dark:bg-white/[0.03] dark:text-amber-300 dark:hover:text-amber-200"
                title="Automatically add relevant emojis to every caption line"
              >
                {emojiBusy ? '…' : 'Add emojis'}
              </button>
              <button
                onClick={() => runEmojis(false)}
                disabled={emojiBusy}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-slate-400 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:text-white"
                title="Remove emojis from captions"
              >
                Remove emojis
              </button>
              <button
                onClick={() => setShowStylePanel((s) => !s)}
                className="rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm text-violet-700 transition hover:border-violet-400/70 hover:text-violet-800 dark:border-violet-800 dark:bg-white/[0.03] dark:text-violet-300 dark:hover:text-violet-200"
              >
                Caption style
              </button>
              <button
                onClick={() => setShowTemplateLibrary(true)}
                className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-emerald-900/30 hover:from-emerald-500 hover:to-teal-500"
              >
                Templates & Burn
              </button>
              {burnedUrl && (
                <a
                  href={burnedUrl}
                  className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-600"
                >
                  Download burned
                </a>
              )}
            </div>
          )}
        </div>

        {showStylePanel && (
          <div className="mb-4">
            <StylePanel style={style} onChange={updateStyle} />
          </div>
        )}

        {showTemplateLibrary && (
          <div className="mb-4">
            <TemplateLibrary
              onApply={(t) => {
                updateStyle(t.style)
                setShowTemplateLibrary(false)
              }}
              onBurn={(t) => {
                setBurningTemplateId(t.id)
                runBurn(t.style)
              }}
              onBack={() => setShowTemplateLibrary(false)}
              burningId={burningTemplateId}
            />
          </div>
        )}

        {tab === 'preview' && (
          <Preview
            video={video}
            cues={cues}
            style={style}
            videoRef={videoRef}
            activeCue={activeCue}
            current={current}
            setCurrent={(t) => {
              setCurrent(t)
            }}
            onCueClick={(cue) => {
              if (videoRef.current) videoRef.current.currentTime = cue.start
              setCurrent(cue.start)
            }}
          />
        )}

        {tab === 'edit' &&
          (hasCues ? (
            <Editor
              cues={cues}
              current={current}
              videoUrl={video.video_url ?? ''}
              videoRef={videoRef}
              onChange={(c) => setCues(c)}
              onSave={async (c, opts) => {
                await onSavemake(c)
                if (!opts?.silent) {
                  setMessage('Captions saved.')
                  setTimeout(() => setMessage(null), 2000)
                }
              }}
            />
          ) : (
            <div className="rounded-xl border border-slate-300 bg-white/70 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
              No captions to edit yet. Use{' '}
              <span className="text-violet-600 dark:text-violet-300">Auto-generate captions</span> or the
              Import / Align tab first.
            </div>
          ))}

        {tab === 'import' && (
          <ImportPanel
            video={video}
            onDone={async (status) => {
              setMessage(
                status === 'ready'
                  ? 'Captions aligned and ready!'
                  : 'Import started…',
              )
              await refreshStatus()
              if (status === 'ready') await loadCues()
              else pollReady()
            }}
          />
        )}
      </div>
    </div>
  )
}

function statusBadge(status: string) {
  const colors: Record<string, string> = {
    uploaded: 'bg-slate-700 text-white',
    processing: 'bg-amber-600 text-white',
    ready: 'bg-emerald-600 text-white',
    transcribed: 'bg-emerald-600 text-white',
    error: 'bg-red-600 text-white',
  }
  const label: Record<string, string> = {
    uploaded: 'Uploaded',
    processing: 'Processing',
    ready: 'Ready',
    transcribed: 'Ready',
    error: 'Error',
  }
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors[status] || 'bg-slate-700'}`}>
      {label[status] || status}
    </span>
  )
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin text-amber-300" viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

interface PreviewProps {
  video: Video
  cues: Cue[]
  style: BurnStyle
  videoRef: React.RefObject<HTMLVideoElement>
  activeCue: Cue | null
  current: number
  setCurrent: (t: number) => void
  onCueClick?: (cue: Cue) => void
}

function Preview({ video, cues, style, videoRef, activeCue, current, setCurrent, onCueClick }: PreviewProps) {
  const duration = video.duration || videoRef.current?.duration || 0
  const vw = videoRef.current?.videoWidth || 1920
  const vh = videoRef.current?.videoHeight || 1080

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="relative">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            src={video.video_url}
            controls
            className="h-full w-full"
            onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
          />
          {activeCue && (
            <StyledCaption
              cue={activeCue}
              current={current}
              width={vw}
              height={vh}
              style={style}
              onClick={() => onCueClick?.(activeCue)}
            />
          )}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {hasCueNote(cues) ? 'Captions overlay below the video as it plays.' : 'No captions yet.'}
        </p>
      </div>

      <div className="rounded-xl border border-slate-300 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-slate-500 dark:text-slate-400">Timeline</span>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{formatTime(current)}</span>
        </div>
        <Timeline
          cues={cues}
          duration={duration}
          current={current}
          onSeek={(t) => {
            if (videoRef.current) videoRef.current.currentTime = t
            setCurrent(t)
          }}
        />
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Cue list</h3>
          {cues.length === 0 ? (
            <p className="text-sm text-slate-500">No cues.</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {cues.map((c, i) => (
                <li
                  key={i}
                  onClick={() => {
                    if (videoRef.current) videoRef.current.currentTime = c.start
                    setCurrent(c.start)
                  }}
                  className={`cursor-pointer rounded px-2 py-1 text-xs transition ${
                    activeCue === c
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 hover:bg-violet-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="mr-2 font-mono text-slate-400 dark:text-slate-500">
                    {formatTime(c.start)}
                  </span>
                  {c.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function hasCueNote(cues: Cue[]) {
  return cues.length > 0
}

function Timeline({
  cues,
  duration,
  current,
  onSeek,
}: {
  cues: Cue[]
  duration: number
  current: number
  onSeek: (t: number) => void
}) {
  const pct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0
  return (
    <div className="relative h-8 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
      {cues.map((c, i) => {
        const cLeft = duration > 0 ? (c.start / duration) * 100 : 0
        const cWidth = duration > 0 ? Math.max(1, ((c.end - c.start) / duration) * 100) : 0
        const words = c.words && c.words.length ? c.words : null
        const cueSpan = Math.max(0.01, (c.end ?? 0) - (c.start ?? 0))
        const inCue = current >= c.start && current < c.end
        return (
          <div
            key={i}
            className={`absolute bottom-1 top-1 overflow-hidden rounded-sm transition ${
              inCue ? 'ring-1 ring-white/80' : ''
            }`}
            style={{ left: `${cLeft}%`, width: `${cWidth}%` }}
            title={c.text}
          >
            {words ? (
              words.map((w, k) => {
                const wLeft = ((w.start - c.start) / cueSpan) * 100
                const wWidth = Math.max(2, ((w.end - w.start) / cueSpan) * 100)
                const wActive = current >= w.start && current < w.end
                return (
                  <button
                    key={k}
                    onClick={() => onSeek(w.start)}
                    className={`absolute bottom-0 top-0 cursor-pointer transition ${
                      wActive
                        ? 'z-10 bg-amber-400'
                        : 'bg-violet-500/60 hover:bg-violet-400'
                    }`}
                    style={{ left: `${wLeft}%`, width: `${wWidth}%` }}
                    title={w.word}
                  />
                )
              })
            ) : (
              <button
                onClick={() => onSeek(c.start)}
                className={`h-full w-full cursor-pointer transition ${
                  inCue ? 'bg-violet-400' : 'bg-violet-500/60 hover:bg-violet-400'
                }`}
                title={c.text}
              />
            )}
          </div>
        )
      })}
      <div
        className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-white shadow"
        style={{ left: `${pct}%` }}
      />
    </div>
  )
}

interface ImportProps {
  video: Video
  onDone: (status: string) => void
}

function ImportPanel({ video, onDone }: ImportProps) {
  const [content, setContent] = useState('')
  const [strategy, setStrategy] = useState('align')
  const [fileContent, setFileContent] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (fileContent) setContent(fileContent)
  }, [fileContent])

  function start() {
    const body = content || fileContent || ''
    if (!body.trim()) {
      alert('Paste captions or choose a file first.')
      return
    }
    setRunning(true)
    api
      .importCaptions(video.id, body, strategy)
      .then(async () => {
        // poll for completion
        const t = setInterval(async () => {
          try {
            const v = await api.getVideo(video.id)
            if (v.status === 'ready') {
              clearInterval(t)
              setRunning(false)
              onDone('ready')
            } else if (v.status === 'error') {
              clearInterval(t)
              setRunning(false)
              alert(`Import failed: ${v.error || 'unknown error'}`)
            }
          } catch {
            clearInterval(t)
            setRunning(false)
          }
        }, 1500)
      })
      .catch((e) => {
        setRunning(false)
        alert(`Error: ${(e as Error).message}`)
      })
  }

  async function onFile(file: File) {
    const text = await file.text()
    setFileContent(text)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">Paste captions</h3>
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
          Paste SRT or VTT text. We can re-time it to match the audio automatically.
        </p>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={14}
          placeholder={'1\n00:00:01,000 --> 00:00:03,500\nHello world\n\n…'}
          className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-600"
        />
        <div className="mt-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            …or upload a file
          </label>
          <input
            type="file"
            accept=".srt,.vtt,.txt"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            className="mt-1 block w-full text-sm text-slate-500 file:mr-3 file:rounded file:border-0 file:bg-slate-200 file:px-3 file:py-2 file:text-sm file:text-slate-700 dark:text-slate-400 dark:file:bg-slate-700 dark:file:text-white"
          />
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-lg font-semibold text-slate-900 dark:text-white">Alignment strategy</h3>
        <div className="space-y-2">
          {[
            {
              id: 'align',
              title: 'Auto-align (recommended)',
              desc: 'Transcribes the audio and re-times each caption by matching its words against what is actually spoken.',
            },
            {
              id: 'offset',
              title: 'Global offset',
              desc: 'Keeps the existing relative timing and applies a single estimated shift. Fast if your captions are close but off by a constant.',
            },
            {
              id: 'keep',
              title: 'Keep timings',
              desc: 'Use the caption timestamps exactly as provided. No alignment performed.',
            },
          ].map((s) => (
            <label
              key={s.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                strategy === s.id
                  ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30'
                  : 'border-slate-300 bg-white/60 hover:border-violet-400/60 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:border-slate-600'
              }`}
            >
              <input
                type="radio"
                name="strategy"
                checked={strategy === s.id}
                onChange={() => setStrategy(s.id)}
                className="mt-1"
              />
              <span>
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{s.title}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{s.desc}</span>
              </span>
            </label>
          ))}
        </div>
        <button
          onClick={start}
          disabled={running}
          className="mt-4 w-full rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
        >
          {running ? 'Aligning…' : 'Import & align captions'}
        </button>
      </div>
    </div>
  )
}

const DEFAULT_STYLE: BurnStyle = {
  font: 'Arial',
  fontSize: 34,
  primaryColor: '#FFFFFF',
  outlineColor: '#000000',
  highlightColor: '#FFD400',
  fontWeight: 'bold',
  outline: 2,
  shadow: 0,
  alignment: 2,
  positionX: 0.5,
  positionY: 0.86,
  lineHeight: 1.15,
  letterSpacing: 0,
  showBox: false,
  backColor: '#000000',
  entryAnimation: 'pop',
}

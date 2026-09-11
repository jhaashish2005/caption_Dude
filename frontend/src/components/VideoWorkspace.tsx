import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { FORMAT_PRESETS, resolveCanvas, safeZoneFor, type FormatId, type ResolvedCanvas } from '../canvas'
import type { Cue, Video } from '../types'
import { formatTime, langLabel, LANGUAGES, statusLabel } from '../utils'
import Editor from './Editor'
import StylePanel from './StylePanel'
import TemplateLibrary from './TemplateLibrary'
import TemplatePicker from './TemplatePicker'
import StyledCaption from './StyledCaption'
import Navbar from './Navbar'
import type { BurnStyle } from '../types'
import { exitMs } from '../motion'

interface Props {
  video: Video
  onBack: () => void
  onUpdated: (v: Video) => void
}

type Tab = 'preview' | 'edit' | 'import'

const EXPORT_FORMATS = [
  { fmt: 'srt' as const, label: 'Subtitles (.srt)' },
  { fmt: 'vtt' as const, label: 'Subtitles (.vtt)' },
  { fmt: 'txt' as const, label: 'Transcript (.txt)' },
  { fmt: 'md' as const, label: 'Markdown (.md)' },
  { fmt: 'docx' as const, label: 'Word (.docx)' },
]

export default function VideoWorkspace({ video, onBack, onUpdated }: Props) {
  const [cues, setCues] = useState<Cue[]>([])
  const [hasCues, setHasCues] = useState(false)
  const [activeCue, setActiveCue] = useState<Cue | null>(null)
  const [current, setCurrent] = useState(0)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null)
  const [tab, setTab] = useState<Tab>('preview')
  const [burnedUrl, setBurnedUrl] = useState<string | null>(null)
  const [lang, setLang] = useState<string>('auto')
  const [enhance, setEnhance] = useState<string>('none')
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false)
  const [burningTemplateId, setBurningTemplateId] = useState<string | null>(null)
  const [burning, setBurning] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [addEmojiEnabled, setAddEmojiEnabled] = useState(true)
  const [emojiBusy, setEmojiBusy] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [stylePanelOpen, setStylePanelOpen] = useState(false)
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
  const burningRef = useRef(false)

  // Always-latest references so export/burn reads the exact current editor and
  // style state at the instant the user clicks Download — never a stale closure.
  const cuesRef = useRef<Cue[]>(cues)
  cuesRef.current = cues
  const styleRef = useRef<BurnStyle>(style)
  styleRef.current = style

  // Signature of the cue/style state the latest burn was made from. A completed
  // burn stays downloadable until the content genuinely changes — comparing a
  // content hash (not object identity) means the background cue reload that
  // happens right after a burn completes does NOT hide the download button.
  const burnedStateRef = useRef<string | null>(null)

  const signatureOf = (cs: Cue[], st: BurnStyle) => JSON.stringify({ cs, st })

  // A completed burn is valid for the exact cues+style it was made from. The
  // moment the user really changes anything (text, timing, style…), drop the
  // old download link so they can never export a stale burn.
  useEffect(() => {
    if (burningRef.current) return
    if (!burnedStateRef.current) return
    if (signatureOf(cues, style) !== burnedStateRef.current) setBurnedUrl(null)
  }, [cues, style])

  // Drive the caption clock from rAF so word progress / karaoke sweeps update
  // smoothly (HTML video "timeupdate" fires too rarely for per-word motion).
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const v = videoRef.current
      if (v && !v.paused && !v.ended && !Number.isNaN(v.currentTime)) {
        setCurrent(v.currentTime)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const [canvasSel, setCanvasSelState] = useState<{ mode: string; aspectRatio: string }>(() => ({
    mode: video.canvas?.mode || 'auto',
    aspectRatio: video.canvas?.aspectRatio || 'auto',
  }))

  const setCanvas = (sel: { mode: string; aspectRatio: string }) => {
    setCanvasSelState(sel)
    if (!burningRef.current) setBurnedUrl(null)
    api.setCanvas(video.id, sel).catch(() => {})
  }

  const styleCanvas = resolveCanvas(video, canvasSel)

  const showInfo = (text: string) => setMessage({ kind: 'info', text })
  const showSuccess = (text: string) => setMessage({ kind: 'success', text })
  const showError = (text: string) => setMessage({ kind: 'error', text })
  const clearMessage = () => setMessage(null)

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

  useEffect(() => { loadCues() }, [loadCues])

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

  const matched = useMemo(() => {
    // Keep the caption mounted a beat past its end so its exit animation plays
    // (same exit window the export's ASS renderer uses).
    const t = current
    const tail = exitMs(style) / 1000 + 0.05
    return cues.find((c) => t >= c.start && t < c.end + tail) || null
  }, [cues, current, style])

  useEffect(() => setActiveCue(matched), [matched])

  function runTranscribe() {
    setLoading(true)
    showInfo('Starting transcription…')
    api
      .transcribe(video.id, lang === 'auto' ? undefined : lang, enhance === 'none' ? undefined : enhance, addEmojiEnabled)
      .then(async () => {
        setMessage({ kind: 'info', text: 'Transcription started. Waiting for results…' })
        await refreshStatus()
        pollReady()
      })
      .catch((e) => {
        showError(`Error: ${(e as Error).message}`)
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
          clearMessage()
          await loadCues()
        } else if (v.status === 'error') {
          clearInterval(t)
          setLoading(false)
          showError(`Error: ${v.error || 'unknown'}`)
        }
      } catch {
        clearInterval(t)
        setLoading(false)
      }
    }, 1500)
  }

  const saveCaptions = (cues: Cue[]) => api.saveCaptions(video.id, cues)

  const isProcessing = video.status === 'processing'

  async function runBurn(style?: BurnStyle) {
    setBurningTemplateId(null)
    setShowTemplateLibrary(false)
    setBurning(true)
    burningRef.current = true
    showInfo('Burning captions into video…')
    const useStyle = style ?? styleRef.current
    const currentCues = cuesRef.current
    try {
      // Persist the current edits BEFORE burning so the export uses exactly
      // what's on screen (single source of truth — never the stale template).
      if (currentCues.length) await saveCaptions(currentCues)
    } catch {
      /* keep burning with whatever is saved */
    }
    api
      .burn(video.id, useStyle)
      .then((r) => {
        refreshStatus()
        if (pollBurnRef.current) window.clearInterval(pollBurnRef.current)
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
              burningRef.current = false
              burnedStateRef.current = signatureOf(currentCues, useStyle)
              setBurnedUrl(downloadUrl)
              setBurning(false)
              showSuccess('Burned video ready!')
            }
          } catch {
            /* keep polling */
          }
        }, 2000)
      })
      .catch((e) => {
        burningRef.current = false
        setBurning(false)
        setMessage({ kind: 'error', text: `Error: ${(e as Error).message}` })
      })
  }

  function exportFile(fmt: 'srt' | 'vtt' | 'txt' | 'md' | 'docx') {
    window.location.href = `/api/videos/${video.id}/captions/export?fmt=${fmt}`
  }

  async function runEmojis(add: boolean) {
    setEmojiBusy(true)
    showInfo(add ? 'Adding emojis to captions…' : 'Removing emojis from captions…')
    try {
      const r = add ? await api.addEmojis(video.id) : await api.removeEmojis(video.id)
      setCues(r.cues)
      setHasCues(r.cues.length > 0)
      showSuccess(add ? 'Emojis added' : 'Emojis removed')
      setTimeout(clearMessage, 2000)
    } catch (e) {
      showError(`Error: ${(e as Error).message}`)
    } finally {
      setEmojiBusy(false)
    }
  }

  function runTranslate() {
    setTranslating(true)
    showInfo('Translating captions to English…')
    api
      .translate(video.id, 'en', video.language ?? undefined)
      .then(async (r) => {
        setCues(r.cues)
        setHasCues(r.cues.length > 0)
        showSuccess('Translation complete.')
        setTimeout(clearMessage, 2000)
      })
      .catch((e) => setMessage({ kind: 'error', text: `Translation failed: ${(e as Error).message}` }))
      .finally(() => setTranslating(false))
  }

  const progressLabel = video.stage ? video.stage.replace('_', ' ') : ''

  /* Close export menu on outside click */
  const exportRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setExportOpen(false)
    }
    window.addEventListener('mousedown', onClick)
    return () => window.removeEventListener('mousedown', onClick)
  }, [])

  const canGenerate = !hasCues && !isProcessing && video.status !== 'error'

  return (
    <div className="min-h-screen">
      <Navbar videoCount={0} processingCount={0} onLogoClick={onBack} />

      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="ui-container flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <button
              onClick={onBack}
              className="ui-btn ui-btn--ghost ui-btn--sm mb-1 -ml-2 !text-slate-400 hover:!text-slate-700 dark:hover:!text-slate-200"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
              Back to library
            </button>
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">{video.original_name}</h1>
              <StatusBadge status={video.status} />
            </div>
            <p className="ui-muted mt-0.5 text-xs">
              {langLabel(video.language)}
              {video.duration ? ` · ${Math.round(video.duration)}s` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {canGenerate && (
              <>
                <select value={lang} onChange={(e) => setLang(e.target.value)} disabled={loading} className="ui-select !w-32" title="Caption language">
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                </select>
                <select value={enhance} onChange={(e) => setEnhance(e.target.value)} disabled={loading} className="ui-select !w-40" title="Audio noise reduction">
                  <option value="none">No noise removal</option>
                  <option value="light">Enhance (light)</option>
                  <option value="medium">Enhance (medium)</option>
                  <option value="strong">Enhance (strong)</option>
                </select>
                <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={addEmojiEnabled} onChange={(e) => setAddEmojiEnabled(e.target.checked)} disabled={loading} className="ui-checkbox" />
                  Auto-emoji
                </label>
                <button onClick={runTranscribe} disabled={loading} className="ui-btn ui-btn--primary ui-btn--md">
                  {loading ? 'Starting…' : 'Generate captions'}
                </button>
              </>
            )}
            {isProcessing && (
              <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <Spinner />
                {progressLabel}…
              </div>
            )}
          </div>
        </div>
      </div>

      {message && (
        <div className={`border-b px-4 py-2 text-sm ${
          message.kind === 'error'
            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            : message.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-accent-200 bg-accent-50 text-accent-700 dark:border-accent-900/60 dark:bg-accent-950/40 dark:text-accent-200'
        }`}>
          <div className="ui-container">{message.text}</div>
        </div>
      )}

      <div className="ui-container py-6">
        {/* Toolbar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="ui-tabs">
            {(['preview', 'edit', 'import'] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`ui-tab ${tab === t ? 'ui-tab--active' : ''}`}
              >
                {t === 'preview' && <PlayIcon key="play" />}
                {t === 'edit' && <EditIcon key="edit" />}
                {t === 'import' && <ImportIcon key="import" />}
                {t === 'preview' ? 'Preview' : t === 'edit' ? 'Edit' : 'Import / Align'}
              </button>
            ))}
          </div>
          {hasCues && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button onClick={() => setStylePanelOpen((o) => !o)} className={`ui-btn ${stylePanelOpen ? 'ui-btn--secondary' : 'ui-btn--ghost'} ui-btn--sm`} title="Caption style">
                <PaletteIcon />
                Style
              </button>
              <button onClick={runTranslate} disabled={translating} className="ui-btn ui-btn--ghost ui-btn--sm" title="Translate captions to English">
                <TranslateIcon />
                {translating ? 'Translating…' : 'Translate to EN'}
              </button>
              <button onClick={() => runEmojis(true)} disabled={emojiBusy} className="ui-btn ui-btn--ghost ui-btn--sm" title="Add emojis — run Emojis to remove">
                <SparkleIcon />
                Add emojis
              </button>
              <div className="relative" ref={exportRef}>
                <button onClick={() => setExportOpen((o) => !o)} className="ui-btn ui-btn--secondary ui-btn--sm">
                  <DownloadIcon />
                  Export
                  <svg className="h-3.5 w-3.5 transition-transform" style={{ transform: exportOpen ? 'rotate(180deg)' : undefined }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                {exportOpen && (
                  <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {EXPORT_FORMATS.map((f) => (
                      <button
                        key={f.fmt}
                        onClick={() => { setExportOpen(false); exportFile(f.fmt) }}
                        className="block w-full px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 hover:text-accent-600 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-accent-400"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                onClick={() => runBurn()}
                disabled={burning}
                className="ui-btn ui-btn--sm bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60"
                title="Burn the current captions &amp; style into the video, then download it"
              >
                <DownloadIcon />
                {burning ? 'Burning…' : 'Burn Video'}
              </button>
              <button onClick={() => setShowTemplateLibrary(true)} className="ui-btn ui-btn--primary ui-btn--sm">
                <LayerIcon />
                Template &amp; Burn
              </button>
              {burnedUrl && (
                <a href={burnedUrl} className="ui-btn ui-btn--sm bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200" title="Download the latest burned video with all your caption edits &amp; styling applied">
                  <DownloadIcon />
                  Download Edited Video
                </a>
              )}
            </div>
          )}
        </div>

        {stylePanelOpen && hasCues && (
          <div className="mb-5">
            <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
              <StylePanel style={style} onChange={updateStyle} canvas={styleCanvas} />
              <div className="ui-card overflow-hidden bg-slate-900 p-3 dark:bg-slate-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    Live preview
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {styleCanvas.width}×{styleCanvas.height} · {styleCanvas.ratioId}
                  </span>
                </div>
                <StyleStage
                  video={video}
                  mainRef={videoRef}
                  resolved={styleCanvas}
                  cues={cues}
                  current={current}
                  style={style}
                />
                <p className="ui-muted mt-2 text-xs">
                  {activeCue
                    ? 'Showing the active caption — changes apply as you play.'
                    : 'No caption playing right now — showing the first caption.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {showTemplateLibrary && (
          <div className="mb-5">
            <TemplateLibrary
              onApply={(t) => {
                updateStyle(t.style)
                setShowTemplateLibrary(false)
              }}
              onBurn={(t) => {
                setBurningTemplateId(t.id)
                const appliedSlug = (styleRef.current?.template || '').toLowerCase().replace(/\s+/g, '')
                const tplSlug = (t.style.template || '').toLowerCase().replace(/\s+/g, '')
                // If this template is the one already applied+edited, burn the
                // CURRENT edited style (preserves the user's tweaks). Otherwise
                // burn the template's own fresh style.
                runBurn(appliedSlug && appliedSlug === tplSlug ? undefined : t.style)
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
            setCurrent={setCurrent}
            canvas={canvasSel}
            onCanvasChange={setCanvas}
            onCueClick={(cue) => {
              if (videoRef.current) videoRef.current.currentTime = cue.start
              setCurrent(cue.start)
            }}
          />
        )}

        {tab === 'edit' &&
          (hasCues ? (
            <div className="space-y-4">
              <TemplatePicker
                onApply={(s) => updateStyle(s)}
              />
              <Editor
                cues={cues}
                current={current}
                videoUrl={video.video_url ?? ''}
                videoRef={videoRef}
                onChange={(c) => setCues(c)}
                onSave={async (c, opts) => {
                  await saveCaptions(c)
                  if (!opts?.silent) {
                    showSuccess('Captions saved.')
                    setTimeout(clearMessage, 2000)
                  }
                }}
              />
            </div>
          ) : (
            <div className="ui-empty">
              <EditIcon className="h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="ui-muted text-xs">No captions to edit yet. Generate captions or use Import / Align first.</p>
            </div>
          ))}

        {tab === 'import' && (
          <ImportPanel
            video={video}
            onDone={async (status) => {
              setMessage(
                status === 'ready'
                  ? { kind: 'success', text: 'Captions aligned and ready!' }
                  : { kind: 'info', text: 'Import started…' },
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

function StatusBadge({ status }: { status: string }) {
  const color: Record<string, string> = {
    uploaded: 'ui-badge--neutral',
    processing: 'ui-badge--warning',
    ready: 'ui-badge--success',
    transcribed: 'ui-badge--success',
    error: 'ui-badge--error',
  }
  return <span className={`ui-badge ${color[status] || 'ui-badge--neutral'}`}>{statusLabel(status)}</span>
}

function Spinner() {
  return (
    <svg className="ui-spinner" viewBox="0 0 24 24" fill="none">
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
  canvas: { mode: string; aspectRatio: string }
  onCanvasChange: (sel: { mode: string; aspectRatio: string }) => void
  onCueClick?: (cue: Cue) => void
}

function Preview({ video, cues, style, videoRef, activeCue, current, setCurrent, canvas, onCanvasChange, onCueClick }: PreviewProps) {
  const duration = video.duration || videoRef.current?.duration || 0
  const [showSafe, setShowSafe] = useState(true)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  const boxRef = useRef<HTMLDivElement>(null)
  const resolved = resolveCanvas(video, canvas)
  const sourceMatch = !video.width || (video.width === resolved.width && video.height === resolved.height)
  const boxRatio = resolved.width / resolved.height

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const update = () => setBoxSize({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [resolved.width, resolved.height])

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500" title="Output format / canvas">Format</label>
          <select
            value={canvas.mode === 'manual' && canvas.aspectRatio !== 'auto' ? canvas.aspectRatio : 'auto'}
            onChange={(e) => {
              const v = e.target.value
              onCanvasChange(v === 'auto' ? { mode: 'auto', aspectRatio: 'auto' } : { mode: 'manual', aspectRatio: v })
            }}
            className="ui-select !w-48"
            title="Choose the output format. Auto picks the closest preset to your source video."
          >
            {FORMAT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label} · {p.dims}</option>
            ))}
          </select>
          <span className="rounded-full border border-slate-300 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
            {resolved.width} × {resolved.height} · {resolved.ratioId}
          </span>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400" title="Show caption safe-area guides">
            <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} className="ui-checkbox" />
            Safe area
          </label>
          {!sourceMatch && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              Source {video.width}×{video.height} → output {resolved.width}×{resolved.height}
            </span>
          )}
        </div>
        <div className="ui-card relative overflow-hidden bg-slate-900 p-0 dark:bg-slate-900">
          <div ref={boxRef} className="relative mx-auto bg-black" style={{ aspectRatio: `${resolved.width} / ${resolved.height}`, width: `min(100%, calc(68vh * ${boxRatio}))` }}>
            <video
              ref={videoRef}
              src={video.video_url}
              controls
              className="absolute inset-0 h-full w-full object-contain"
              onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
            />
            {activeCue && (
              <StyledCaption
                cue={activeCue}
                current={current}
                width={boxSize.w}
                height={boxSize.h}
                style={style}
                safeRatio={resolved.ratioId}
                onClick={() => onCueClick?.(activeCue)}
              />
            )}
            {showSafe && <SafeAreaOverlay ratioId={resolved.ratioId} />}
          </div>
        </div>
        <p className="ui-muted mt-2 text-xs">
          {cues.length ? 'Captions overlay below the video as it plays.' : 'No captions yet. Generate or import captions to get started.'}
        </p>
      </div>

      <div className="ui-card p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="ui-muted text-xs">Timeline</span>
          <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">{formatTime(current)}</span>
        </div>
        <div className="mt-3">
          <Timeline
            cues={cues}
            duration={duration}
            current={current}
            onSeek={(t) => {
              if (videoRef.current) videoRef.current.currentTime = t
              setCurrent(t)
            }}
          />
        </div>
        <div className="mt-4">
          <h4 className="ui-section-title mb-2 text-sm">Cue list</h4>
          {cues.length === 0 ? (
            <p className="ui-muted text-xs">No cues.</p>
          ) : (
            <ul className="max-h-64 space-y-0.5 overflow-y-auto pr-1">
              {cues.map((c, i) => (
                <li
                  key={i}
                  onClick={() => {
                    if (videoRef.current) videoRef.current.currentTime = c.start
                    setCurrent(c.start)
                  }}
                  className={`cursor-pointer rounded-md px-2 py-1 text-xs transition ${
                    activeCue === c
                      ? 'bg-accent-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`mr-2 font-mono ${activeCue === c ? 'text-accent-200' : 'text-slate-400 dark:text-slate-500'}`}>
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

function SafeAreaOverlay({ ratioId }: { ratioId: FormatId }) {
  const z = safeZoneFor(ratioId)
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div
        className="absolute border border-dashed border-white/30"
        style={{ top: `${z.top * 100}%`, bottom: `${z.bottom * 100}%`, left: `${z.left * 100}%`, right: `${z.right * 100}%` }}
      />
    </div>
  )
}

function StyleStage({ video, mainRef, resolved, cues, current, style }: {
  video: Video
  mainRef: React.RefObject<HTMLVideoElement>
  resolved: ResolvedCanvas
  cues: Cue[]
  current: number
  style: BurnStyle
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const prevRef = useRef<HTMLVideoElement>(null)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  const [soundOn, setSoundOn] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [selfTime, setSelfTime] = useState<number | null>(null)
  const playingRef = useRef(false)
  playingRef.current = playing
  const ratio = resolved.width / resolved.height

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const update = () => setBoxSize({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [resolved.width, resolved.height])

  // While the stage is playing on its own, track its own clock so caption
  // progress / karaoke follow the preview, not the (possibly paused) main player.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const loop = () => {
      const v = prevRef.current
      if (v && !v.paused && !v.ended && !Number.isNaN(v.currentTime)) setSelfTime(v.currentTime)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  // Mirror the main player as long as the user hasn't taken over the stage:
  // seek to its time and match play/pause so the style preview shows the real
  // video running alongside the captions.
  useEffect(() => {
    const main = mainRef.current
    const prev = prevRef.current
    if (!main || !prev) return
    const sync = () => {
      if (playingRef.current) return
      if (Math.abs(prev.currentTime - main.currentTime) > 0.5) {
        prev.currentTime = main.currentTime
      }
      if (prev.paused !== main.paused) {
        if (main.paused) prev.pause()
        else prev.play().catch(() => {})
      }
    }
    const onMeta = () => {
      prev.currentTime = main.currentTime
      if (!main.paused) prev.play().catch(() => {})
    }
    main.addEventListener('timeupdate', sync)
    main.addEventListener('seeked', sync)
    main.addEventListener('play', sync)
    main.addEventListener('pause', sync)
    main.addEventListener('loadedmetadata', onMeta)
    onMeta()
    return () => {
      main.removeEventListener('timeupdate', sync)
      main.removeEventListener('seeked', sync)
      main.removeEventListener('play', sync)
      main.removeEventListener('pause', sync)
      main.removeEventListener('loadedmetadata', onMeta)
    }
  }, [mainRef])

  const togglePlay = () => {
    const v = prevRef.current
    if (!v) return
    if (v.paused) {
      const main = mainRef.current
      if (main && Math.abs(main.currentTime - v.currentTime) < 5) {
        v.currentTime = main.currentTime
      }
      if (main && !main.paused) main.pause()  // one source of audio at a time
      setSoundOn(true)  // playing the stage means hearing it too
      setSelfTime(v.currentTime)
      v.play().catch(() => {})
      setPlaying(true)
    } else {
      v.pause()
      setPlaying(false)
    }
  }

  // The stage follows its OWN clock once the user drives it, so cue switching
  // keeps pace with the video instead of a (possibly paused) main player.
  const clock = selfTime !== null ? selfTime : current
  const stageCue = useMemo(() => {
    const t = clock
    const tail = exitMs(style) / 1000 + 0.05
    return cues.find((c) => t >= c.start && t < c.end + tail) || null
  }, [cues, clock, style])
  const displayCue = stageCue ?? (cues[0] ?? null)
  const displayCurrent = stageCue ? clock : (cues[0]?.words?.[0]?.start ?? clock)

  return (
    <div
      ref={boxRef}
      className="relative mx-auto overflow-hidden bg-slate-950"
      style={{ aspectRatio: `${resolved.width} / ${resolved.height}`, width: `min(100%, calc(52vh * ${ratio}))` }}
    >
      <video
        ref={prevRef}
        src={video.video_url}
        muted={!soundOn}
        playsInline
        preload="auto"
        className="absolute inset-0 h-full w-full object-contain"
      />
      {displayCue && (
        <StyledCaption
          cue={displayCue}
          current={displayCurrent}
          width={boxSize.w}
          height={boxSize.h}
          style={style}
          idle={stageCue === null}
          safeRatio={resolved.ratioId}
        />
      )}
      <SafeAreaOverlay ratioId={resolved.ratioId} />

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {!playing && (
          <button
            onClick={togglePlay}
            title={playing ? 'Pause preview' : 'Play preview'}
            className="pointer-events-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:scale-105 hover:bg-black/65"
          >
            <PlayIcon className="ml-0.5 h-5 w-5" />
          </button>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-2 right-2 flex gap-1.5">
        <button
          onClick={() => setSoundOn((s) => !s)}
          title={soundOn ? 'Mute audio' : 'Unmute audio'}
          className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65"
        >
          {soundOn ? <VolumeIcon className="h-4 w-4" /> : <MuteIcon className="h-4 w-4" />}
        </button>
        <button
          onClick={togglePlay}
          title={playing ? 'Pause preview' : 'Play preview'}
          className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/65"
        >
          {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="ml-0.5 h-4 w-4" />}
        </button>
      </div>
    </div>
  )
}

function Timeline({ cues, duration, current, onSeek }: {
  cues: Cue[]
  duration: number
  current: number
  onSeek: (t: number) => void
}) {
  const pct = duration > 0 ? Math.min(100, (current / duration) * 100) : 0
  return (
    <div className="relative h-7 w-full overflow-hidden rounded-md bg-slate-200 dark:bg-slate-800">
      {cues.map((c, i) => {
        const cLeft = duration > 0 ? (c.start / duration) * 100 : 0
        const cWidth = duration > 0 ? Math.max(1, ((c.end - c.start) / duration) * 100) : 0
        const words = c.words && c.words.length ? c.words : null
        const cueSpan = Math.max(0.01, (c.end ?? 0) - (c.start ?? 0))
        const inCue = current >= c.start && current < c.end
        return (
          <div
            key={i}
            className={`absolute bottom-1 top-1 overflow-hidden rounded-sm transition ${inCue ? 'ring-1 ring-white/80' : ''}`}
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
                    className={`absolute bottom-0 top-0 cursor-pointer transition ${wActive ? 'z-10 bg-accent-400' : 'bg-accent-500/60 hover:bg-accent-400'}`}
                    style={{ left: `${wLeft}%`, width: `${wWidth}%` }}
                    title={w.word}
                  />
                )
              })
            ) : (
              <button
                onClick={() => onSeek(c.start)}
                className={`h-full w-full cursor-pointer transition ${inCue ? 'bg-accent-400' : 'bg-accent-500/60 hover:bg-accent-400'}`}
                title={c.text}
              />
            )}
          </div>
        )
      })}
      <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-white shadow" style={{ left: `${pct}%` }} />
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
  const [error, setError] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  useEffect(() => {
    if (fileContent) setContent(fileContent)
  }, [fileContent])

  function start() {
    const body = content || fileContent || ''
    if (!body.trim()) {
      setError('Paste captions or choose a file first.')
      return
    }
    setError(null)
    setRunning(true)
    api
      .importCaptions(video.id, body, strategy)
      .then(async () => {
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
              setError(`Import failed: ${v.error || 'unknown error'}`)
            }
          } catch {
            clearInterval(t)
            setRunning(false)
          }
        }, 1500)
      })
      .catch((e) => {
        setRunning(false)
        setError(`Error: ${(e as Error).message}`)
      })
  }

  async function onFile(file: File) {
    const text = await file.text()
    setFileContent(text)
    setFileName(file.name)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="ui-card p-5">
        <h3 className="ui-section-title text-base">Paste captions</h3>
        <p className="ui-muted mt-1 text-xs">
          Paste SRT or VTT text. We can re-time it to match the audio automatically.
        </p>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={12}
          placeholder={'1\n00:00:01,000 --> 00:00:03,500\nHello world\n\n…'}
          className="ui-textarea mt-3 font-mono text-xs"
        />
        <div className="mt-3">
          <label className="ui-label">…or upload a file</label>
          <input
            type="file"
            accept=".srt,.vtt,.txt"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            className="block w-full text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:text-slate-700 hover:file:bg-slate-200 dark:text-slate-400 dark:file:bg-slate-800 dark:file:text-slate-200 dark:hover:file:bg-slate-700"
          />
          {fileName && <p className="ui-muted mt-1 text-xs">Loaded: <span className="font-medium text-slate-700 dark:text-slate-300">{fileName}</span></p>}
        </div>
      </div>

      <div className="ui-card p-5">
        <h3 className="ui-section-title text-base">Alignment strategy</h3>
        <div className="mt-3 space-y-2">
          {[
            { id: 'align', title: 'Auto-align (recommended)', desc: 'Transcribes the audio and re-times each caption by matching its words against what is actually spoken.' },
            { id: 'offset', title: 'Global offset', desc: 'Keeps existing relative timing and applies a single estimated shift. Fast if captions are close but off by a constant.' },
            { id: 'keep', title: 'Keep timings', desc: 'Use the caption timestamps exactly as provided. No alignment performed.' },
          ].map((s) => (
            <label
              key={s.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                strategy === s.id
                  ? 'border-accent-400 bg-accent-50/50 dark:bg-accent-950/30'
                  : 'border-slate-300 bg-white hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-slate-600'
              }`}
            >
              <input
                type="radio"
                name="strategy"
                checked={strategy === s.id}
                onChange={() => setStrategy(s.id)}
                className="ui-checkbox mt-0.5"
              />
              <span>
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{s.title}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{s.desc}</span>
              </span>
            </label>
          ))}
        </div>
        {error && (
          <div className="ui-alert ui-alert--error mt-3">{error}</div>
        )}
        <button onClick={start} disabled={running} className="ui-btn ui-btn--primary ui-btn--lg mt-4 w-full">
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
  highlightColor: '#FFB6A6',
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

/* ── Small inline icons (stroke-based, consistent) ─────────────────── */

function PlayIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polygon points="6 3 20 12 6 21 6 3" fill="currentColor" stroke="none"/></svg>
}
function EditIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
}
function ImportIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
}
function PaletteIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-1a3 3 0 0 1 3-3h2a3 3 0 0 0 3-3 10 10 0 0 0-10-10Z"/><circle cx="7.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1" fill="currentColor"/></svg>
}
function TranslateIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2v3"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>
}
function SparkleIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v4"/><path d="M12 17v4"/><path d="M3 12h4"/><path d="M17 12h4"/><path d="M12 8a4 4 0 0 0 4 4 4 4 0 0 0-4 4 4 4 0 0 0-4-4 4 4 0 0 0 4-4Z"/></svg>
}
function DownloadIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 13 7 8"/><line x1="12" y1="3" x2="12" y2="13"/></svg>
}
function LayerIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m12 2 2 4h-4z"/><path d="m17 12 5-3V6l-5 6"/><path d="M7 12 2 9v3l5 6"/><path d="M17 12v3l-5 6-5-6v-3"/></svg>
}
function PauseIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
}
function VolumeIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>
}
function MuteIcon(props: { className?: string }) {
  return <svg className={props.className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/><line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>
}
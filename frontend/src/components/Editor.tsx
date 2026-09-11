import { useEffect, useRef, useState } from 'react'
import type { Cue, Word } from '../types'
import { formatTime, parseTime } from '../utils'

interface Props {
  cues: Cue[]
  current: number
  videoUrl: string
  videoRef: React.RefObject<HTMLVideoElement>
  onChange: (cues: Cue[]) => void
  onSave: (cues: Cue[], opts?: { silent?: boolean }) => void
}

const msToTime = (s: number) => formatTime(s)

export default function Editor({ cues, current, videoUrl, videoRef, onChange, onSave }: Props) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [search, setSearch] = useState('')
  const tInputRef = useRef<HTMLInputElement>(null)
  const [past, setPast] = useState<Cue[][]>([])
  const [future, setFuture] = useState<Cue[][]>([])
  const [wordsOpen, setWordsOpen] = useState<Set<number>>(new Set())

  function commit(next: Cue[]) {
    setPast((p) => [...p.slice(-49), cues])
    setFuture([])
    onChange(next)
  }

  function undo() {
    if (!past.length) return
    const prev = past[past.length - 1]
    setPast((p) => p.slice(0, -1))
    setFuture((f) => [...f, cues])
    onChange(prev)
  }

  function redo() {
    if (!future.length) return
    const nextCues = future[future.length - 1]
    setFuture((f) => f.slice(0, -1))
    setPast((p) => [...p, cues])
    onChange(nextCues)
  }

  function duplicateCue(i: number) {
    const c = cues[i]
    const dup = { ...c, start: c.start + (c.end - c.start), end: c.end + (c.end - c.start) }
    const next = [...cues]
    next.splice(i + 1, 0, dup)
    commit(next)
  }

  function splitCue(i: number) {
    const c = cues[i]
    const text = c.text || ''
    if (text.trim().length < 2) return
    const mid = Math.floor(text.length / 2)
    let cut = text.lastIndexOf(' ', mid)
    if (cut <= 0) cut = text.indexOf(' ', mid)
    if (cut <= 0 || cut >= text.length - 1) return
    const left = text.slice(0, cut).trim()
    const right = text.slice(cut).trim()
    const midTime = c.start + (c.end - c.start) / 2
    const next = [...cues]
    next.splice(
      i,
      1,
      syncWordsForText({ ...c, end: midTime }, left),
      syncWordsForText({ ...c, start: midTime }, right),
    )
    commit(next)
  }

  function mergeCue(i: number) {
    if (i <= 0) return
    const prev = cues[i - 1]
    const c = cues[i]
    const mergedText = `${prev.text} ${c.text}`.trim()
    const merged = [
      ...cues.slice(0, i - 1),
      syncWordsForText({ ...prev, end: c.end }, mergedText),
      ...cues.slice(i + 1),
    ]
    commit(merged)
  }

  // Autosave: persist edits shortly after they change, silently
  const firstRender = useRef(true)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const t = setTimeout(() => onSaveRef.current(cues, { silent: true }), 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues])

  function setCue(i: number, patch: Partial<Cue>) {
    const next = cues.map((c, idx) => (idx === i ? { ...c, ...patch } : c))
    onChange(next)
  }

  function moveCue(i: number, delta: number) {
    const next = cues.map((c, idx) => {
      if (idx !== i) return c
      const start = Math.max(0, c.start + delta)
      const end = Math.max(start + 0.05, c.end + delta)
      return { ...c, start, end }
    })
    onChange(next)
  }

  async function handleSave() {
    setSaving(true)
    await onSave(cues)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  function addCueAtTime() {
    const t = videoRef.current?.currentTime ?? current
    const text = window.prompt('Caption text:')
    if (text === null) return
    const next = [...cues, { start: t, end: t + 2.5, text }].sort((a, b) => a.start - b.start)
    commit(next)
  }

  const q = search.trim().toLowerCase()

  function ensureWords(c: Cue): Cue {
    if (c.words && c.words.length) return c
    const toks = (c.text || '').trim().split(/\s+/).filter(Boolean)
    if (!toks.length) return c
    const dur = Math.max(0.01, (c.end ?? 0) - (c.start ?? 0))
    const step = dur / toks.length
    const words = toks.map((word, k) => ({
      word,
      start: Math.round(((c.start ?? 0) + k * step) * 1000) / 1000,
      end: Math.round(((c.start ?? 0) + (k + 1) * step) * 1000) / 1000,
    }))
    return { ...c, words }
  }

  // Re-sync a cue's per-word data with edited caption text so the live preview
  // AND the burnt export always match what the user typed. Timing is preserved
  // when the word count is unchanged; otherwise the new words are re-timed
  // evenly across the cue (same as ensureWords).
  function syncWordsForText(c: Cue, newText: string): Cue {
    const toks = newText.trim().split(/\s+/).filter(Boolean)
    if (toks.length && c.words && toks.length === c.words.length) {
      return { ...c, text: newText, words: c.words.map((w, k) => ({ ...w, word: toks[k] })) }
    }
    if (!toks.length) return { ...c, text: newText, words: [] }
    const dur = Math.max(0.01, (c.end ?? 0) - (c.start ?? 0))
    const step = dur / toks.length
    const words = toks.map((word, k) => ({
      word,
      start: Math.round(((c.start ?? 0) + k * step) * 1000) / 1000,
      end: Math.round(((c.start ?? 0) + (k + 1) * step) * 1000) / 1000,
    }))
    return { ...c, text: newText, words }
  }

  function setCueText(i: number, newText: string) {
    onChange(cues.map((c, idx) => (idx === i ? syncWordsForText(c, newText) : c)))
  }

  function textFromWords(words: Word[]): string {
    return words.map((w) => w.word.trim()).filter(Boolean).join(' ')
  }

  function toggleWords(i: number) {
    setWordsOpen((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
    const c = cues[i]
    if (!c.words || !c.words.length) {
      const withWords = cues.map((x, idx) => (idx === i ? ensureWords(x) : x))
      onChange(withWords)
    }
  }

  function setWord(i: number, wi: number, patch: Partial<{ word: string; start: number; end: number }>) {
    const c = cues[i]
    const wc = ensureWords(c)
    const words = wc.words!.map((w, idx) => (idx === wi ? { ...w, ...patch } : w))
    const start = words.length ? Math.min(words[0].start, c.start ?? 0) : c.start
    const end = words.length ? Math.max(words[words.length - 1].end, c.end ?? 0) : c.end
    onChange(cues.map((x, idx) => (idx === i ? { ...x, words, start, end, text: textFromWords(words) } : x)))
  }

  function addWord(i: number) {
    const c = ensureWords(cues[i])
    const last = c.words!.length ? c.words![c.words!.length - 1] : { start: c.start ?? 0, end: c.end ?? 0 }
    const gap = Math.max(0.05, (last.end - last.start) / 2)
    const words = [...c.words!, { word: '', start: last.end, end: last.end + gap }]
    onChange(cues.map((x, idx) => (idx === i ? { ...x, words, text: textFromWords(words) } : x)))
  }

  function removeWord(i: number, wi: number) {
    const c = cues[i]
    const words = (c.words || []).filter((_, idx) => idx !== wi)
    const patch: Partial<Cue> = { words, text: words.length ? textFromWords(words) : '' }
    if (words.length) {
      patch.start = Math.min(c.start ?? 0, words[0].start)
      patch.end = Math.max(c.end ?? 0, words[words.length - 1].end)
    }
    onChange(cues.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
  }

  function rebalanceWords(i: number) {
    const c = ensureWords(cues[i])
    const words = c.words || []
    onChange(cues.map((x, idx) => (idx === i ? { ...x, words, text: textFromWords(words) } : x)))
  }

  const visibleCues = cues
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !q || c.text.toLowerCase().includes(q))

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="ui-section-title text-base">Edit captions</h3>
            <span className="ui-muted text-xs">
              {q ? `${visibleCues.length}/${cues.length}` : cues.length} cues · now {formatTime(current)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search…"
              className="ui-input !w-44 !py-1.5 !text-xs sm:!w-52"
            />
            <button onClick={addCueAtTime} className="ui-btn ui-btn--secondary ui-btn--sm">
              <PlusIcon /> Add at playhead
            </button>
            <button onClick={undo} disabled={!past.length} className="ui-btn ui-btn--secondary ui-btn--sm !px-2" title="Undo">
              <UndoIcon />
            </button>
            <button onClick={redo} disabled={!future.length} className="ui-btn ui-btn--secondary ui-btn--sm !px-2" title="Redo">
              <RedoIcon />
            </button>
            <button onClick={handleSave} disabled={saving} className="ui-btn ui-btn--primary ui-btn--sm">
              {saved ? <CheckIcon /> : null}
              {saved ? 'Saved' : saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {visibleCues.map(({ c, i }) => (
            <div key={i} className="ui-card p-3">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="w-5 text-right text-xs text-slate-400 tabular-nums">{i + 1}</span>
                <input
                  value={msToTime(c.start)}
                  onChange={(e) => { const v = parseTime(e.target.value); if (v !== null) setCue(i, { start: v }) }}
                  className="ui-input !w-24 !px-2 !py-1 !text-xs font-mono"
                />
                <span className="text-slate-400 dark:text-slate-500">→</span>
                <input
                  value={msToTime(c.end)}
                  onChange={(e) => { const v = parseTime(e.target.value); if (v !== null) setCue(i, { end: v }) }}
                  className="ui-input !w-24 !px-2 !py-1 !text-xs font-mono"
                />
                <div className="ml-auto flex items-center gap-1">
                  <CueAction onClick={() => videoRef.current && (videoRef.current.currentTime = c.start)} title="Jump to cue">
                    <PlaySmIcon />
                  </CueAction>
                  <CueAction onClick={() => moveCue(i, -0.25)} title="Earlier 0.25s">−0.25</CueAction>
                  <CueAction onClick={() => moveCue(i, 0.25)} title="Later 0.25s">+0.25</CueAction>
                  <CueAction onClick={() => duplicateCue(i)} title="Duplicate">
                    <CopyIcon />
                  </CueAction>
                  <CueAction onClick={() => splitCue(i)} title="Split in two">
                    <SplitIcon />
                  </CueAction>
                  <CueAction onClick={() => mergeCue(i)} disabled={i === 0} title="Merge with previous">
                    <MergeIcon />
                  </CueAction>
                  <CueAction onClick={() => toggleWords(i)} active={wordsOpen.has(i)} title="Edit word timings">
                    <TypeIcon />
                  </CueAction>
                  <CueAction onClick={() => commit(cues.filter((_, idx) => idx !== i))} danger title="Delete">
                    <TrashIcon />
                  </CueAction>
                </div>
              </div>
              <textarea
                value={c.text}
                onChange={(e) => setCueText(i, e.target.value)}
                rows={Math.max(1, Math.min(3, c.text.split('\n').length))}
                className="ui-textarea !text-sm"
              />
              {wordsOpen.has(i) && (
                <WordStrip
                  cue={c}
                  onWord={(wi, patch) => setWord(i, wi, patch)}
                  onAdd={() => addWord(i)}
                  onRemove={(wi) => removeWord(i, wi)}
                  onRebalance={() => rebalanceWords(i)}
                  onMark={(t) => videoRef.current && (videoRef.current.currentTime = t)}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="ui-card h-fit p-4">
        <div className="relative mb-3 aspect-video w-full overflow-hidden rounded-lg bg-black">
          <video ref={videoRef} src={videoUrl} controls className="h-full w-full" />
        </div>
        <h3 className="ui-section-title mb-2 text-sm">Tips</h3>
        <ul className="list-disc space-y-2 pl-4 text-xs text-slate-500 dark:text-slate-400">
          <li>Use the play button to jump the video to a cue and fine-tune it.</li>
          <li>−0.25 / +0.25 nudge a cue earlier / later by a quarter second.</li>
          <li>Edit timestamps directly; use <code className="text-accent-600 dark:text-accent-400">HH:MM:SS.mmm</code>.</li>
          <li>Changes autosave as you work.</li>
        </ul>
        <input ref={tInputRef} className="hidden" />
        <button
          onClick={() => {
            const i = cues.findIndex((c) => current >= c.start && current < c.end)
            if (i >= 0 && i < cues.length - 1) {
              const next = cues[i + 1]
              if (videoRef.current) videoRef.current.currentTime = next.start
            }
          }}
          className="ui-btn ui-btn--secondary ui-btn--sm mt-4 w-full"
        >
          Jump to next cue
        </button>
      </div>
    </div>
  )
}

function CueAction({ children, onClick, disabled, danger, active, title }: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  active?: boolean
  title?: string
}) {
  const base = active
    ? 'border-accent-400 bg-accent-50 text-accent-700 dark:border-accent-700 dark:bg-accent-900/40 dark:text-accent-200'
    : danger
      ? 'border-slate-200 text-slate-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-red-800 dark:hover:bg-red-950/40 dark:hover:text-red-400'
      : 'border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex h-7 items-center justify-center gap-1 rounded-md border px-1.5 text-xs transition disabled:opacity-40 ${base}`}
    >
      {children}
    </button>
  )
}

interface WordStripProps {
  cue: Cue
  onWord: (wi: number, patch: Partial<{ word: string; start: number; end: number }>) => void
  onAdd: () => void
  onRemove: (wi: number) => void
  onRebalance: () => void
  onMark: (t: number) => void
}

function WordStrip({ cue, onWord, onRemove, onAdd, onRebalance, onMark }: WordStripProps) {
  const words = cue.words && cue.words.length ? cue.words : []
  const span = Math.max(0.01, (cue.end ?? 0) - (cue.start ?? 0))

  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
      <div className="mb-2 flex items-center justify-between">
        <span className="ui-label !mb-0">Words ({words.length})</span>
        <div className="flex gap-1.5">
          <button onClick={onRebalance} className="ui-btn ui-btn--sm ui-btn--ghost !px-2" title="Re-split evenly across the cue">
            Re-split
          </button>
          <button onClick={onAdd} className="ui-btn ui-btn--sm ui-btn--secondary !px-2" title="Add a trailing word">
            <PlusIcon /> Add word
          </button>
        </div>
      </div>

      {words.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No word timings yet. &quot;Re-split&quot; to build word-level captions from this text.
        </p>
      ) : (
        <div className="space-y-1.5">
          <div className="relative h-5 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
            {words.map((w, k) => {
              const left = ((w.start - cue.start) / span) * 100
              const width = Math.max(2, ((w.end - w.start) / span) * 100)
              return (
                <div
                  key={k}
                  title={w.word}
                  className="absolute top-0 h-full border-r border-white/60 bg-accent-500/70 dark:border-slate-950"
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              )
            })}
          </div>
          {words.map((w, k) => (
            <div key={k} className="flex flex-wrap items-center gap-1.5">
              <span className="w-5 text-right font-mono text-[10px] text-slate-400">{k + 1}</span>
              <input
                value={w.word}
                onChange={(e) => onWord(k, { word: e.target.value })}
                className="ui-input min-w-[7rem] flex-1 !px-2 !py-1 !text-xs"
              />
              <input
                value={formatTime(w.start)}
                onChange={(e) => { const v = parseTime(e.target.value); if (v !== null) onWord(k, { start: v }) }}
                className="ui-input !w-20 !px-2 !py-1 !text-[11px] font-mono"
                title="Word start time"
              />
              <span className="text-[10px] text-slate-400">→</span>
              <input
                value={formatTime(w.end)}
                onChange={(e) => { const v = parseTime(e.target.value); if (v !== null) onWord(k, { end: v }) }}
                className="ui-input !w-20 !px-2 !py-1 !text-[11px] font-mono"
                title="Word end time"
              />
              <button onClick={() => onMark(w.start)} className="ui-btn ui-btn--sm ui-btn--ghost !px-1.5" title="Seek video to this word">
                <PlaySmIcon />
              </button>
              <button onClick={() => onRemove(k)} className="ui-btn ui-btn--sm ui-btn--ghost !px-1.5 !text-red-500 dark:!text-red-400" title="Remove this word">
                <TrashIcon />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── Icons ──────────────────────────────────────────────────────────── */

function PlaySmIcon() {
  return <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3" /></svg>
}
function CopyIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
}
function SplitIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="12" cy="19" r="2.5"/><path d="M6 7.5v9a2 2 0 0 0 2 2h4"/><path d="M18 7.5v9a2 2 0 0 1-2 2h-4"/><path d="M9.5 5h5"/></svg>
}
function MergeIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="12" cy="19" r="2.5"/><path d="M6 7.5v1a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-1"/><path d="M12 10.5V16.5"/></svg>
}
function TypeIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
}
function TrashIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
}
function PlusIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
}
function UndoIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>
}
function RedoIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>
}
function CheckIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
}
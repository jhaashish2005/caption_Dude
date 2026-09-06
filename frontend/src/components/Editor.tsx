import { useEffect, useRef, useState } from 'react'
import type { Cue } from '../types'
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

  // Commit a changed cue list, pushing the previous state onto the undo stack
  // so every structural edit (split / merge / duplicate / delete / add) can be
  // undone and redone.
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
    // Split text at the word boundary closest to the middle.
    const mid = Math.floor(text.length / 2)
    let cut = text.lastIndexOf(' ', mid)
    if (cut <= 0) cut = text.indexOf(' ', mid)
    if (cut <= 0 || cut >= text.length - 1) return
    const left = text.slice(0, cut).trim()
    const right = text.slice(cut).trim()
    const midTime = c.start + (c.end - c.start) / 2
    const next = [...cues]
    next.splice(i, 1, { ...c, text: left, end: midTime }, { ...c, text: right, start: midTime })
    commit(next)
  }

  function mergeCue(i: number) {
    if (i <= 0) return
    const prev = cues[i - 1]
    const c = cues[i]
    const merged = [
      ...cues.slice(0, i - 1),
      { ...prev, text: `${prev.text} ${c.text}`.trim(), end: c.end },
      ...cues.slice(i + 1),
    ]
    commit(merged)
  }

  // Autosave: persist edits to the backend shortly after they change, without
  // cluttering the UI with a "saved" message on every keystroke. Only fires
  // after the first render so opening the editor alone doesn't save.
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
      const shrink = String(sign(delta))
      const start = Math.max(0, c.start + delta)
      const end = Math.max(start + 0.05, c.end + delta)
      void shrink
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
    const next = [...cues, { start: t, end: t + 2.5, text }].sort(
      (a, b) => a.start - b.start,
    )
    commit(next)
  }

  const q = search.trim().toLowerCase()

  // Build evenly-timed word timestamps for a cue's text when it has none, so
  // word-level editing works even for plain (non-aligned) captions.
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

  function toggleWords(i: number) {
    setWordsOpen((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
    // If opening a plain cue, materialise its words so they can be edited.
    const c = cues[i]
    if (!c.words || !c.words.length) {
      const withWords = cues.map((x, idx) => (idx === i ? ensureWords(x) : x))
      onChange(withWords)
    }
  }

  // Update one word's text/timing and keep the cue's start/end in sync with its
  // first and last word boundaries.
  function setWord(i: number, wi: number, patch: Partial<{ word: string; start: number; end: number }>) {
    const c = cues[i]
    const wc = ensureWords(c)
    const words = wc.words!.map((w, idx) => (idx === wi ? { ...w, ...patch } : w))
    const start = words.length ? Math.min(words[0].start, c.start ?? 0) : c.start
    const end = words.length ? Math.max(words[words.length - 1].end, c.end ?? 0) : c.end
    onChange(cues.map((x, idx) => (idx === i ? { ...x, words, start, end } : x)))
  }

  function addWord(i: number) {
    const c = ensureWords(cues[i])
    const last = c.words!.length ? c.words![c.words!.length - 1] : { start: c.start ?? 0, end: c.end ?? 0 }
    const gap = Math.max(0.05, (last.end - last.start) / 2)
    const words = [...c.words!, { word: '', start: last.end, end: last.end + gap }]
    onChange(cues.map((x, idx) => (idx === i ? { ...x, words } : x)))
  }

  function removeWord(i: number, wi: number) {
    const c = cues[i]
    const words = (c.words || []).filter((_, idx) => idx !== wi)
    const patch: Partial<Cue> = { words }
    if (words.length) {
      patch.start = Math.min(c.start ?? 0, words[0].start)
      patch.end = Math.max(c.end ?? 0, words[words.length - 1].end)
    }
    onChange(cues.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
  }

  function rebalanceWords(i: number) {
    onChange(cues.map((x, idx) => (idx === i ? ensureWords(x) : x)))
  }

  const visibleCues = cues
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !q || c.text.toLowerCase().includes(q))

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Caption editor</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search captions…"
              className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:w-52 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:placeholder:text-slate-600"
            />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {q ? `${visibleCues.length}/${cues.length}` : cues.length} cues · now {formatTime(current)}
            </span>
            <button
              onClick={addCueAtTime}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              + Add at playhead
            </button>
            <button
              onClick={undo}
              disabled={!past.length}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Undo last change"
            >
              ↩ Undo
            </button>
            <button
              onClick={redo}
              disabled={!future.length}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Redo last undone change"
            >
              ↪ Redo
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-1.5 text-sm font-medium text-white shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
            >
              {saved ? 'Saved ✓' : saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {visibleCues.map(({ c, i }) => (
            <div
              key={i}
              className="rounded-lg border border-slate-200 bg-white/70 p-3 transition hover:border-violet-400/50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-600"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="w-6 text-right text-xs text-slate-500">{i + 1}</span>
                <input
                  value={msToTime(c.start)}
                  onChange={(e) => {
                    const v = parseTime(e.target.value)
                    if (v !== null) setCue(i, { start: v })
                  }}
                  className="w-24 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:w-28 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />
                <span className="text-slate-400 dark:text-slate-500">→</span>
                <input
                  value={msToTime(c.end)}
                  onChange={(e) => {
                    const v = parseTime(e.target.value)
                    if (v !== null) setCue(i, { end: v })
                  }}
                  className="w-24 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:w-28 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                />
                <div className="ml-2 flex gap-1">
                  <button
                    onClick={() =>
                      videoRef.current && (videoRef.current.currentTime = c.start)
                    }
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Jump to cue"
                  >
                    ▶
                  </button>
                  <button
                    onClick={() => moveCue(i, -0.25)}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Earlier 0.25s"
                  >
                    −0.25
                  </button>
                  <button
                    onClick={() => moveCue(i, 0.25)}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Later 0.25s"
                  >
                    +0.25
                  </button>
                  <button
                    onClick={() => duplicateCue(i)}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Duplicate cue"
                  >
                    ⧉
                  </button>
                  <button
                    onClick={() => splitCue(i)}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Split cue in two"
                  >
                    ✂ Split
                  </button>
                  <button
                    onClick={() => mergeCue(i)}
                    disabled={i === 0}
                    className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Merge with the previous cue"
                  >
                    ⇪ Merge
                  </button>
                  <button
                    onClick={() => toggleWords(i)}
                    className={`rounded border px-2 py-0.5 text-xs ${
                      wordsOpen.has(i)
                        ? 'border-violet-400 bg-violet-100 text-violet-700 dark:border-violet-700 dark:bg-violet-900/40 dark:text-violet-200'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                    title="Edit individual words and their timings"
                  >
                    ⌨ Words
                  </button>
                  <button
                    onClick={() => commit(cues.filter((_, idx) => idx !== i))}
                    className="rounded border border-red-200 px-2 py-0.5 text-xs text-red-500 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                    title="Delete cue"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <textarea
                value={c.text}
                onChange={(e) => setCue(i, { text: e.target.value })}
                rows={Math.max(1, Math.min(3, c.text.split('\n').length))}
                className="w-full resize-y rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:ml-8 sm:w-[calc(100%-2rem)] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {wordsOpen.has(i) && (
                <WordStrip cue={c} onWord={(wi, patch) => setWord(i, wi, patch)} onAdd={() => addWord(i)} onRemove={(wi) => removeWord(i, wi)} onRebalance={() => rebalanceWords(i)} onMark={(t) => videoRef.current && (videoRef.current.currentTime = t)} />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="relative mb-3 aspect-video w-full overflow-hidden rounded bg-black">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            className="h-full w-full"
          />
        </div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Tips</h3>
        <ul className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <li>• Use the ▶ button to jump the video to a cue and fine-tune it.</li>
          <li>• −0.25 / +0.25 nudge a cue earlier / later by a quarter second.</li>
          <li>• Edit timestamps directly; use <code className="text-violet-500 dark:text-violet-300">HH:MM:SS.mmm</code>.</li>
          <li>• Changes are local until you press <span className="font-medium text-slate-900 dark:text-white">Save</span>.</li>
        </ul>
        <input ref={tInputRef} className="hidden" />

        <h3 className="mt-6 mb-2 text-sm font-semibold text-slate-900 dark:text-white">Playhead</h3>
        <button
          onClick={() => {
            const i = cues.findIndex((c) => current >= c.start && current < c.end)
            if (i >= 0 && i < cues.length - 1) {
              const next = cues[i + 1]
              if (videoRef.current) videoRef.current.currentTime = next.start
            }
          }}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Jump to next cue
        </button>
      </div>
    </div>
  )
}

function sign(n: number) {
  return n >= 0 ? '+' : '-'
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
    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-700 dark:bg-slate-950/40">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Words <span className="font-normal text-slate-400">({words.length})</span>
        </span>
        <div className="flex gap-1.5">
          <button
            onClick={onRebalance}
            className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Re-split evenly across the cue"
          >
            Re-split
          </button>
          <button
            onClick={onAdd}
            className="rounded border border-violet-300 px-2 py-0.5 text-xs text-violet-600 hover:bg-violet-50 dark:border-violet-800 dark:text-violet-300 dark:hover:bg-violet-950"
            title="Add a trailing word"
          >
            + Add word
          </button>
        </div>
      </div>

      {words.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No word timings yet. &quot;Re-split&quot; to build word-level captions from this text.
        </p>
      ) : (
        <div className="space-y-1.5">
          {/* Visual timing bar */}
          <div className="relative h-5 w-full overflow-hidden rounded bg-slate-200 dark:bg-slate-800">
            {words.map((w, k) => {
              const left = ((w.start - cue.start) / span) * 100
              const width = Math.max(2, ((w.end - w.start) / span) * 100)
              return (
                <div
                  key={k}
                  title={w.word}
                  className="absolute top-0 h-full border-r border-white/60 bg-violet-500/70 dark:border-slate-950"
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
                className="min-w-[7rem] flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                value={formatTime(w.start)}
                onChange={(e) => {
                  const v = parseTime(e.target.value)
                  if (v !== null) onWord(k, { start: v })
                }}
                className="w-21 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                title="Word start time"
              />
              <span className="text-[10px] text-slate-400">→</span>
              <input
                value={formatTime(w.end)}
                onChange={(e) => {
                  const v = parseTime(e.target.value)
                  if (v !== null) onWord(k, { end: v })
                }}
                className="w-21 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                title="Word end time"
              />
              <button
                onClick={() => onMark(w.start)}
                className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Seek video to this word"
              >
                ▶
              </button>
              <button
                onClick={() => onRemove(k)}
                className="rounded border border-red-200 px-1.5 py-0.5 text-[10px] text-red-500 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                title="Remove this word"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

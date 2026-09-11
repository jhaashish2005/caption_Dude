import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { BurnStyle, CaptionTemplate } from '../types'
import StyledCaption from './StyledCaption'

interface Props {
  onApply: (style: BurnStyle) => void
}

const WORD_GAP = 0.8
const PREVIEW_TEXT = 'YOUR CAPTION'

export default function TemplatePicker({ onApply }: Props) {
  const [templates, setTemplates] = useState<CaptionTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setTemplates(await api.listTemplates())
    } catch {
      /* ignore */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const pick = (t: CaptionTemplate) => {
    setSelectedId(t.id)
    onApply(t.style)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
        <Spinner /> Loading templates…
      </div>
    )
  }

  if (templates.length === 0) return null

  return (
    <div className="ui-card p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="ui-section-title text-sm">Caption templates</h3>
        <span className="ui-muted text-xs">Click to apply instantly</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => pick(t)}
            title={`Apply "${t.name}" style`}
            className={`group flex w-36 shrink-0 flex-col overflow-hidden rounded-lg border text-left transition ${
              selectedId === t.id
                ? 'border-accent-400 ring-2 ring-accent-400/40'
                : 'border-[#E5E5E2] hover:border-accent-400/60 dark:border-[#2A2A2A]'
            }`}
          >
            <div className="relative aspect-video w-full overflow-hidden rounded-t-lg bg-slate-900">
              <TemplateThumb template={t} />
              {selectedId === t.id && (
                <div className="absolute right-1.5 top-1.5 rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-semibold text-white">✓</div>
              )}
            </div>
            <div className="px-2 py-1.5">
              <span className={`block truncate text-xs font-medium ${
                selectedId === t.id ? 'text-accent-400' : 'text-slate-700 dark:text-slate-200'
              }`}>
                {t.name}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// Small static caption-style thumbnail (no video — cheap).
function TemplateThumb({ template }: { template: CaptionTemplate }) {
  const text = (template.preview || PREVIEW_TEXT).trim()
  const words = text.split(/\s+/).filter(Boolean).map((w, i) => ({
    word: w,
    start: i * WORD_GAP,
    end: (i + 1) * WORD_GAP,
  }))
  const cue = { start: 0, end: words.length * WORD_GAP + 0.5, text, words }
  return (
    <div className="h-full w-full">
      <StyledCaption
        cue={cue}
        current={0.3}
        width={192}
        height={108}
        style={template.style}
      />
    </div>
  )
}

function Spinner() {
  return <svg className="ui-spinner h-3.5 w-3.5" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
}

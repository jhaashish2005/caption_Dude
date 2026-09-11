import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { CaptionTemplate, TemplateInput } from '../types'
import CaptionTemplatePreview from './CaptionTemplatePreview'
import TemplateEditor from './TemplateEditor'
import CoverflowCarousel from './CoverflowCarousel'

// One shared lightweight preview clip, reused by every template card.
// Swap this file to change the demo footage (no code changes needed).
const PREVIEW_VIDEO = '/preview.mp4'

interface Props {
  onApply: (t: CaptionTemplate) => void
  onBurn?: (t: CaptionTemplate) => void
  onBack?: () => void
  burningId?: string | null
  carousel?: boolean
}

export default function TemplateLibrary({ onApply, onBurn, onBack, burningId, carousel }: Props) {
  const [templates, setTemplates] = useState<CaptionTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CaptionTemplate | null | 'new'>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [appliedId, setAppliedId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setTemplates(await api.listTemplates())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function saveTemplate(input: TemplateInput) {
    if (editing === 'new') {
      await api.createTemplate(input)
    } else if (editing) {
      await api.updateTemplate(editing.id, input)
    }
    await load()
  }

  async function doDelete(id: string) {
    setDeleting(id)
    try {
      await api.deleteTemplate(id)
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setDeleting(null)
    }
  }

  const apply = (t: CaptionTemplate) => {
    setAppliedId(t.id)
    onApply(t)
    window.setTimeout(() => setAppliedId((cur) => (cur === t.id ? null : cur)), 1200)
  }

  return (
    <div className="ui-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="ui-section-title">Caption templates</h3>
          <p className="ui-muted mt-0.5 text-xs">
            One-click caption configurations — fonts, colours, layout, word behaviour and animation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setEditing('new')} className="ui-btn ui-btn--secondary ui-btn--sm">
            <PlusIcon /> New template
          </button>
          {onBack && (
            <button onClick={onBack} className="ui-btn ui-btn--ghost ui-btn--sm">
              Close
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="ui-alert ui-alert--error mb-4">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500 dark:text-slate-400">
          <Spinner /> Loading templates…
        </div>
      ) : templates.length === 0 ? (
        <div className="ui-empty px-6">
          <svg className="h-8 w-8 text-slate-300 dark:text-slate-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>
          <p className="ui-muted text-xs">No templates yet. Create your first one with “New template”.</p>
        </div>
      ) : (
        carousel ? (
          <CoverflowCarousel templates={templates} onApply={apply} />
        ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <div
              key={t.id}
              onMouseEnter={() => {
                // Touch devices have no reliable hover; they use tap instead.
                if (!isCoarsePointer()) setActiveId(t.id)
              }}
              onMouseLeave={() => {
                if (!isCoarsePointer()) setActiveId((cur) => (cur === t.id ? null : cur))
              }}
              className="ui-card ui-card--hover flex flex-col overflow-hidden p-0"
            >
              <div className="relative overflow-hidden">
                <CaptionTemplatePreview
                  template={t}
                  videoSrc={PREVIEW_VIDEO}
                  isActive={activeId === t.id}
                  onActivate={() => setActiveId(t.id)}
                  onDeactivate={() => setActiveId((cur) => (cur === t.id ? null : cur))}
                />
                <div className="absolute left-2 top-2 flex gap-1.5">
                  <span className={`ui-badge ${t.customizable === 'Full' ? 'ui-badge--success' : 'ui-badge--warning'}`}>
                    {t.customizable}
                  </span>
                  {t.isCustom && (
                    <span className="ui-badge bg-slate-900/80 text-white dark:bg-black/80">Custom</span>
                  )}
                </div>
                {appliedId === t.id && (
                  <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/80">
                    <span className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-emerald-700">✓ Applied</span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="truncate font-medium text-slate-900 dark:text-white">{t.name}</h4>
                  <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-slate-400">{t.isCustom ? 'Custom' : 'Pro'}</span>
                </div>
                <p className="ui-muted mt-1 line-clamp-2 text-xs">{t.description}</p>
                {t.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="ui-badge ui-badge--accent !px-1.5 !py-0 !text-[10px]">{tag}</span>
                    ))}
                  </div>
                )}
                {t.features.length > 0 && (
                  <ul className="mt-2 space-y-0.5">
                    {t.features.slice(0, 3).map((f, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <CheckIcon /> {f}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center gap-1.5 border-t border-slate-200 p-2.5 dark:border-slate-800">
                <button onClick={() => apply(t)} className="ui-btn ui-btn--primary ui-btn--sm flex-1">
                  {appliedId === t.id ? 'Applied' : 'Apply'}
                </button>
                {onBurn && (
                  <button
                    onClick={() => onBurn(t)}
                    disabled={burningId === t.id}
                    className="ui-btn ui-btn--secondary ui-btn--sm"
                  >
                    {burningId === t.id ? 'Burning…' : 'Burn'}
                  </button>
                )}
                {t.isCustom && (
                  <>
                    <button onClick={() => setEditing(t)} title="Edit template" className="ui-btn ui-btn--secondary ui-btn--sm !px-2">
                      <EditIcon />
                    </button>
                    <button
                      onClick={() => doDelete(t.id)}
                      disabled={deleting === t.id}
                      title="Delete template"
                      className="ui-btn ui-btn--danger ui-btn--sm !px-2"
                    >
                      {deleting === t.id ? <Spinner /> : <TrashIcon />}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {editing !== null && (
        <TemplateEditor
          template={editing === 'new' ? null : editing}
          onSave={saveTemplate}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

function Spinner() {
  return <svg className="ui-spinner h-3.5 w-3.5" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
}

function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
}

function PlusIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
}
function CheckIcon() {
  return <svg className="h-3 w-3 text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
}
function EditIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
}
function TrashIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
}
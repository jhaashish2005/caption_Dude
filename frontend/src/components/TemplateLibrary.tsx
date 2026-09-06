import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import type { CaptionTemplate, TemplateInput } from '../types'
import TemplatePreview from './TemplatePreview'
import TemplateEditor from './TemplateEditor'

interface Props {
  onApply: (t: CaptionTemplate) => void
  onBurn?: (t: CaptionTemplate) => void
  onBack?: () => void
  burningId?: string | null
}

export default function TemplateLibrary({ onApply, onBurn, onBack, burningId }: Props) {
  const [templates, setTemplates] = useState<CaptionTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CaptionTemplate | null | 'new'>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [appliedId, setAppliedId] = useState<string | null>(null)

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

  useEffect(() => {
    load()
  }, [load])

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
    <div className="rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Caption templates</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            One-click caption configurations — fonts, colours, layout, word behaviour and animation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing('new')}
            className="rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-sm font-medium text-violet-700 transition hover:border-violet-400/70 hover:text-violet-800 dark:border-violet-800 dark:bg-white/[0.03] dark:text-violet-300 dark:hover:text-violet-200"
          >
            + New template
          </button>
          {onBack && (
            <button
              onClick={onBack}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-14 text-center text-sm text-slate-500 dark:text-slate-400">Loading templates…</div>
      ) : templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No templates yet. Create your first one with “+ New template”.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <div
              key={t.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/60 transition hover:-translate-y-1 hover:border-violet-400/50 hover:shadow-xl hover:shadow-violet-500/10 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-violet-400/50 dark:hover:shadow-2xl dark:hover:shadow-violet-900/20"
            >
              <div className="relative">
                <TemplatePreview template={t} />
                <div className="absolute left-2 top-2 flex gap-1.5">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    t.customizable === 'Full' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                  }`}>
                    {t.customizable}
                  </span>
                  {t.isCustom && (
                    <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-medium text-white">Custom</span>
                  )}
                </div>
                {appliedId === t.id && (
                  <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/70 backdrop-blur-sm">
                    <span className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-emerald-700">✓ Applied</span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col px-4 py-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-slate-900 dark:text-white">{t.name}</h4>
                  <span className="text-[10px] font-medium text-slate-400">{t.isCustom ? 'Custom' : 'Pro'}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{t.description}</p>
                {t.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-600 dark:bg-violet-950/40 dark:text-violet-300">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {t.features.length > 0 && (
                  <ul className="mt-2 space-y-0.5">
                    {t.features.slice(0, 3).map((f, i) => (
                      <li key={i} className="flex items-start gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="mt-0.5 text-emerald-500">✓</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex items-center gap-2 border-t border-slate-200 px-4 py-2.5 dark:border-white/10">
                <button
                  onClick={() => apply(t)}
                  className="flex-1 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-medium text-white shadow shadow-violet-600/30 transition hover:from-violet-500 hover:to-fuchsia-500"
                >
                  Apply
                </button>
                {onBurn && (
                  <button
                    onClick={() => onBurn(t)}
                    disabled={burningId === t.id}
                    className="rounded-lg border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 transition hover:border-emerald-400/70 hover:text-emerald-800 disabled:opacity-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200"
                  >
                    {burningId === t.id ? 'Burning…' : 'Burn'}
                  </button>
                )}
                {t.isCustom && (
                  <>
                    <button
                      onClick={() => setEditing(t)}
                      title="Edit template"
                      className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-slate-600 transition hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => doDelete(t.id)}
                      disabled={deleting === t.id}
                      title="Delete template"
                      className="rounded-lg border border-red-200 px-2 py-1.5 text-xs text-red-600 transition hover:border-red-400 hover:text-red-800 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:text-red-300"
                    >
                      {deleting === t.id ? '…' : '✕'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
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
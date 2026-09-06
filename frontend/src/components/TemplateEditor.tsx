import { useEffect, useState } from 'react'
import type { AnimMode, BurnStyle, CaptionTemplate, TemplateInput, TextCase, WordBehavior } from '../types'
import TemplatePreview from './TemplatePreview'

interface Props {
  template: CaptionTemplate | null
  onSave: (input: TemplateInput) => Promise<void> | void
  onClose: () => void
}

const FONTS = ['DejaVu Sans', 'Arial', 'Arial Black', 'Times New Roman', 'Courier New', 'Verdana', 'Georgia', 'Helvetica']
const WEIGHTS: { value: BurnStyle['fontWeight']; label: string }[] = [
  { value: 'normal', label: 'Regular' },
  { value: 'bold', label: 'Bold' },
  { value: 'black', label: 'Black' },
  { value: 'light', label: 'Light' },
]
const CASE_MODES: { value: TextCase; label: string }[] = [
  { value: 'none', label: 'As typed' },
  { value: 'uppercase', label: 'UPPERCASE' },
  { value: 'lowercase', label: 'lowercase' },
  { value: 'capitalize', label: 'Capitalize' },
]
const BEHAVIORS: { value: WordBehavior; label: string }[] = [
  { value: 'none', label: 'Static (no word highlight)' },
  { value: 'active-highlight', label: 'Active word highlight' },
  { value: 'emphasis', label: 'Word-by-word emphasis' },
]
const ANIMS: { value: AnimMode; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'pop', label: 'Pop' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide-up', label: 'Slide up' },
  { value: 'bounce', label: 'Bounce' },
]
const ALIGNS: { value: number; label: string }[] = [
  { value: 2, label: 'Bottom center' },
  { value: 1, label: 'Bottom left' },
  { value: 3, label: 'Bottom right' },
  { value: 5, label: 'Middle center' },
  { value: 8, label: 'Top center' },
]
const SLUGS = ['mrbeast', 'hormozi', 'imangadzhi', 'aliabdaal', 'bubble', 'devinjatho', 'editingschool', 'rajshamani', 'varunmayya', 'mumbai', 'neon', 'retro', 'classic']

const DEFAULT_STYLE: BurnStyle = {
  font: 'Arial',
  fontSize: 28,
  primaryColor: '#FFFFFF',
  highlightColor: '#FFD400',
  inactiveColor: '#D4D4D8',
  outlineColor: '#000000',
  backColor: '#000000',
  shadowColor: '#000000',
  outline: 2,
  shadow: 1,
  bold: true,
  fontWeight: 'bold',
  textCase: 'none',
  letterSpacing: 0,
  lineHeight: 1.15,
  positionX: 0.5,
  positionY: 0.85,
  alignment: 2,
  showBox: false,
  wordBehavior: 'active-highlight',
  entryAnimation: 'pop',
  exitAnimation: 'fade',
  wordAnimation: 'none',
  animationDuration: 280,
  template: 'classic',
}

function defaultTemplate(): TemplateInput {
  return {
    name: 'My Template',
    description: '',
    preview: 'Your stunning caption',
    bestFor: '',
    customizable: 'Full',
    tags: [],
    features: [],
    style: { ...DEFAULT_STYLE },
    isCustom: true,
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block text-slate-600 dark:text-slate-300">{label}</span>
      {children}
    </label>
  )
}

const inputCls =
  'w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'

export default function TemplateEditor({ template, onSave, onClose }: Props) {
  const [input, setInput] = useState<TemplateInput>(() =>
    template
      ? {
          name: template.name,
          description: template.description,
          preview: template.preview,
          bestFor: template.bestFor,
          customizable: template.customizable,
          tags: template.tags,
          features: template.features,
          style: { ...template.style },
          isCustom: template.isCustom,
        }
      : defaultTemplate(),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const setStyle = (patch: Partial<BurnStyle>) =>
    setInput((s) => ({ ...s, style: { ...s.style, ...patch } }))
  const setMeta = (patch: Partial<TemplateInput>) =>
    setInput((s) => ({ ...s, ...patch }))

  const previewTemplate: CaptionTemplate = {
    id: template?.id ?? 'preview',
    name: input.name,
    description: input.description,
    preview: input.preview,
    bestFor: input.bestFor,
    customizable: input.customizable,
    tags: input.tags,
    features: input.features,
    style: input.style,
    isCustom: input.isCustom ?? false,
    createdAt: template?.createdAt ?? '',
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await onSave(input)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {template ? `Edit template — ${template.name}` : 'Create custom template'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every value is a live-forwarding caption configuration.
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Close"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-6 p-6 lg:grid-cols-2">
          {/* LEFT: live preview + identity */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Live preview</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">Updates as you edit</span>
            </div>
            <TemplatePreview template={previewTemplate} />

            <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Identity</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Row label="Template name">
                  <input className={inputCls} value={input.name}
                    onChange={(e) => setMeta({ name: e.target.value })} />
                </Row>
                <Row label="Preview text">
                  <input className={inputCls} value={input.preview}
                    onChange={(e) => setMeta({ preview: e.target.value })} />
                </Row>
                <Row label="Short description">
                  <input className={inputCls} value={input.description}
                    onChange={(e) => setMeta({ description: e.target.value })} />
                </Row>
                <Row label="Best for">
                  <input className={inputCls} value={input.bestFor}
                    onChange={(e) => setMeta({ bestFor: e.target.value })} />
                </Row>
                <Row label="Customizable">
                  <select className={inputCls} value={input.customizable}
                    onChange={(e) => setMeta({ customizable: e.target.value as 'Full' | 'Partial' })}>
                    <option value="Full">Full</option>
                    <option value="Partial">Partial</option>
                  </select>
                </Row>
                <Row label="Tags (comma separated)">
                  <input className={inputCls} value={input.tags.join(', ')}
                    onChange={(e) => setMeta({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
                </Row>
                <div className="sm:col-span-2">
                  <Row label="Features (one per line)">
                    <textarea rows={3} className={inputCls} value={input.features.join('\n')}
                      onChange={(e) => setMeta({ features: e.target.value.split('\n').map((t) => t.trim()).filter(Boolean) })} />
                  </Row>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: style config */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Typography</h3>
              <div className="grid grid-cols-2 gap-3">
                <Row label="Font family">
                  <select className={inputCls} value={input.style.font ?? 'Arial'}
                    onChange={(e) => setStyle({ font: e.target.value })}>
                    {FONTS.map((f) => <option key={f}>{f}</option>)}
                  </select>
                </Row>
                <Row label="Font weight">
                  <select className={inputCls} value={input.style.fontWeight ?? 'normal'}
                    onChange={(e) => setStyle({ fontWeight: e.target.value as BurnStyle['fontWeight'] })}>
                    {WEIGHTS.map((w) => <option key={w.value as string} value={w.value as string}>{w.label}</option>)}
                  </select>
                </Row>
                <Row label={`Font size · ${input.style.fontSize ?? 28}px`}>
                  <input type="range" min={12} max={72} value={input.style.fontSize ?? 28}
                    onChange={(e) => setStyle({ fontSize: Number(e.target.value) })} className="w-full accent-violet-500" />
                </Row>
                <Row label="Text case">
                  <select className={inputCls} value={input.style.textCase ?? 'none'}
                    onChange={(e) => setStyle({ textCase: e.target.value as TextCase })}>
                    {CASE_MODES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </Row>
                <Row label={`Letter spacing · ${input.style.letterSpacing ?? 0}px`}>
                  <input type="range" min={0} max={8} step={0.5} value={input.style.letterSpacing ?? 0}
                    onChange={(e) => setStyle({ letterSpacing: Number(e.target.value) })} className="w-full accent-violet-500" />
                </Row>
                <Row label={`Line height · ${input.style.lineHeight ?? 1.15}`}>
                  <input type="range" min={0.8} max={2} step={0.05} value={input.style.lineHeight ?? 1.15}
                    onChange={(e) => setStyle({ lineHeight: Number(e.target.value) })} className="w-full accent-violet-500" />
                </Row>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Colours</h3>
              <div className="grid grid-cols-3 gap-3">
                {([
                  ['primaryColor', 'Text'],
                  ['highlightColor', 'Highlight'],
                  ['inactiveColor', 'Inactive word'],
                  ['outlineColor', 'Stroke'],
                  ['backColor', 'Background'],
                  ['shadowColor', 'Shadow'],
                ] as [keyof BurnStyle, string][]).map(([key, label]) => (
                  <label key={key} className="block text-xs">
                    <span className="mb-1 block text-slate-600 dark:text-slate-300">{label}</span>
                    <input type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(input.style[key] as string) ? (input.style[key] as string) : '#000000'}
                      onChange={(e) => setStyle({ [key]: e.target.value } as Partial<BurnStyle>)}
                      className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950" />
                  </label>
                ))}
                <div className="col-span-3 grid grid-cols-2 gap-3">
                  <Row label={`Outline width · ${input.style.outline ?? 0}`}>
                    <input type="range" min={0} max={6} value={input.style.outline ?? 0}
                      onChange={(e) => setStyle({ outline: Number(e.target.value) })} className="w-full accent-violet-500" />
                  </Row>
                  <Row label={`Shadow depth · ${input.style.shadow ?? 0}`}>
                    <input type="range" min={0} max={6} value={input.style.shadow ?? 0}
                      onChange={(e) => setStyle({ shadow: Number(e.target.value) })} className="w-full accent-violet-500" />
                  </Row>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={input.style.bold ?? false}
                      onChange={(e) => setStyle({ bold: e.target.checked })} className="accent-violet-500" />
                    Bold text
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={input.style.showBox ?? false}
                      onChange={(e) => setStyle({ showBox: e.target.checked })} className="accent-violet-500" />
                    Opaque box behind text
                  </label>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Layout</h3>
              <div className="grid grid-cols-2 gap-3">
                <Row label="Alignment">
                  <select className={inputCls} value={input.style.alignment ?? 2}
                    onChange={(e) => setStyle({ alignment: Number(e.target.value) })}>
                    {ALIGNS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </Row>
                <Row label={`X position · ${Math.round((input.style.positionX ?? 0.5) * 100)}%`}>
                  <input type="range" min={0} max={100} value={Math.round((input.style.positionX ?? 0.5) * 100)}
                    onChange={(e) => setStyle({ positionX: Number(e.target.value) / 100 })} className="w-full accent-violet-500" />
                </Row>
                <Row label={`Y position · ${Math.round((input.style.positionY ?? 0.85) * 100)}%`}>
                  <input type="range" min={0} max={100} value={Math.round((input.style.positionY ?? 0.85) * 100)}
                    onChange={(e) => setStyle({ positionY: Number(e.target.value) / 100 })} className="w-full accent-violet-500" />
                </Row>
                <Row label="Max lines">
                  <input type="number" min={1} max={5} className={inputCls} value={input.style.maxLines ?? ''}
                    onChange={(e) => setStyle({ maxLines: e.target.value ? Number(e.target.value) : undefined })} />
                </Row>
                <Row label="Max words per caption">
                  <input type="number" min={1} max={20} className={inputCls} value={input.style.maxWords ?? ''}
                    onChange={(e) => setStyle({ maxWords: e.target.value ? Number(e.target.value) : undefined })} />
                </Row>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Word behaviour &amp; animation</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Row label="Word behaviour">
                    <select className={inputCls} value={input.style.wordBehavior ?? 'none'}
                      onChange={(e) => setStyle({ wordBehavior: e.target.value as WordBehavior })}>
                      {BEHAVIORS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
                    </select>
                  </Row>
                </div>
                <Row label="Entry animation">
                  <select className={inputCls} value={input.style.entryAnimation ?? 'none'}
                    onChange={(e) => setStyle({ entryAnimation: e.target.value as AnimMode })}>
                    {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </Row>
                <Row label="Word animation">
                  <select className={inputCls} value={input.style.wordAnimation ?? 'none'}
                    onChange={(e) => setStyle({ wordAnimation: e.target.value as AnimMode })}>
                    {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </Row>
                <Row label="Exit animation">
                  <select className={inputCls} value={input.style.exitAnimation ?? 'none'}
                    onChange={(e) => setStyle({ exitAnimation: e.target.value as AnimMode })}>
                    {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </Row>
                <Row label={`Animation duration · ${input.style.animationDuration ?? 280}ms`}>
                  <input type="range" min={100} max={700} step={10} value={input.style.animationDuration ?? 280}
                    onChange={(e) => setStyle({ animationDuration: Number(e.target.value) })} className="w-full accent-violet-500" />
                </Row>
                <Row label="Burn renderer">
                  <select className={inputCls} value={input.style.template ?? 'classic'}
                    onChange={(e) => setStyle({ template: e.target.value })}>
                    {SLUGS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Row>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4 dark:border-white/10">
          {error && <span className="mr-auto text-xs text-red-600 dark:text-red-400">{error}</span>}
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving || !input.name.trim()}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-fuchsia-500 disabled:opacity-50"
          >
            {saving ? 'Saving…' : template ? 'Save template' : 'Create template'}
          </button>
        </div>
      </div>
    </div>
  )
}
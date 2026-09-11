import type { AnimMode, BurnStyle, CaptionSyncStyle } from '../types'
import { FONTS } from '../fonts'

interface Props {
  style: BurnStyle
  onChange: (patch: Partial<BurnStyle>) => void
  canvas?: { width: number; height: number; ratioId: string }
}

const WEIGHTS: { value: BurnStyle['fontWeight']; label: string }[] = [
  { value: 'normal', label: 'Regular' },
  { value: 'bold', label: 'Bold' },
  { value: 'black', label: 'Black' },
  { value: 'light', label: 'Light' },
]
const ANIMS: { value: AnimMode | 'none'; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'pop', label: 'Pop' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide-up', label: 'Slide up' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'zoom', label: 'Zoom in' },
  { value: 'slam', label: 'Slam' },
  { value: 'blur-in', label: 'Blur in' },
]
const EXIT_ANIMS: { value: AnimMode | 'none'; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'fade', label: 'Fade out' },
  { value: 'slide-out', label: 'Slide down' },
  { value: 'pop', label: 'Pop out' },
  { value: 'bounce', label: 'Bounce out' },
  { value: 'zoom-out', label: 'Zoom out' },
]
const WORD_ANIMS: { value: AnimMode | 'none'; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'pop', label: 'Pop' },
  { value: 'fade', label: 'Fade in' },
  { value: 'slide-up', label: 'Slide up' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'kinetic-slam', label: 'Kinetic slam' },
  { value: 'zoom', label: 'Zoom in' },
  { value: 'weight', label: 'Weight shift' },
  { value: 'karaoke', label: 'Karaoke sweep' },
  { value: 'highlight', label: 'Highlight' },
]
const SYNC_STYLES: { value: CaptionSyncStyle; label: string; hint: string }[] = [
  { value: 'default', label: 'Default (template)', hint: 'Keeps the template\u2019s own speech behavior' },
  { value: 'word-sync', label: 'Word Sync', hint: 'Each word appears on its own timestamp' },
  { value: 'sentence-highlight', label: 'Sentence + Word Highlight', hint: 'Full line, spoken word colourised' },
  { value: 'phrase-pop', label: 'Phrase Pop', hint: 'Words pop in phrase by phrase' },
  { value: 'karaoke-sweep', label: 'Karaoke Sweep', hint: 'Words fill left-to-right as spoken' },
  { value: 'focus-word', label: 'Focus Word', hint: 'Only the current word on screen' },
  { value: 'progressive-line', label: 'Progressive Line', hint: 'Line builds word by word' },
  { value: 'word-emphasis', label: 'Word Emphasis', hint: 'Spoken keyword colourised, no motion' },
  { value: 'beat-sync', label: 'Beat / Emphasis Sync', hint: 'Words alternate and pop to the beat' },
]

const ALIGNS: { value: number; label: string }[] = [
  { value: 2, label: 'Bottom center' },
  { value: 1, label: 'Bottom left' },
  { value: 3, label: 'Bottom right' },
  { value: 5, label: 'Middle center' },
  { value: 8, label: 'Top center' },
]

export default function StylePanel({ style, onChange, canvas }: Props) {
  const set = (patch: Partial<BurnStyle>) => onChange(patch)
  const showBox = style.showBox !== false && !!style.backColor
  const fontSize = style.fontSize ?? 34

  return (
    <div className="ui-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="ui-section-title text-base">Caption style &amp; position</h3>
        <span className="ui-muted text-xs">Applied live to the preview</span>
      </div>

      {/* Speech-synced caption behaviour layered on top of the template's own
          design — mirrors shared/sync_styles.json so the burn behaves the same. */}
      <label className="mb-4 block">
        <span className="ui-label">Caption Behavior</span>
        <select
          value={style.syncStyle ?? 'default'}
          onChange={(e) => set({ syncStyle: e.target.value as CaptionSyncStyle })}
          className="ui-select mt-1"
        >
          {SYNC_STYLES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <span className="mt-1 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">
          {SYNC_STYLES.find((s) => s.value === (style.syncStyle ?? 'default'))?.hint ?? ''}
          {' \u2014 '}switches synchronised to word timestamps, applies on top of any template.
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="ui-label">Font</span>
          <select value={style.font || 'Arial'} onChange={(e) => set({ font: e.target.value })} className="ui-select">
            {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">
            Size <span className="float-right text-slate-900 dark:text-white">{fontSize}px</span>
          </span>
          <input type="range" min={12} max={72} value={fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })} className="ui-range mt-2" />
          {canvas && (
            <span className="mt-1 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">
              ≈ {Math.max(8, Math.round((fontSize * canvas.height) / 720))}px @ {canvas.height}px-tall output
            </span>
          )}
        </label>

        <label className="block">
          <span className="ui-label">Weight</span>
          <select
            value={style.fontWeight ?? (style.bold ? 'bold' : 'normal')}
            onChange={(e) => set({ fontWeight: e.target.value as BurnStyle['fontWeight'] })}
            className="ui-select"
          >
            {WEIGHTS.map((w) => <option key={w.value as string} value={w.value as string}>{w.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">Text colour</span>
          <input type="color" value={style.primaryColor ?? '#FFFFFF'} onChange={(e) => set({ primaryColor: e.target.value })} className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900" />
        </label>

        <label className="block">
          <span className="ui-label">Highlight colour</span>
          <input type="color" value={style.highlightColor ?? '#FFB6A6'} onChange={(e) => set({ highlightColor: e.target.value })} className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900" />
        </label>

        <label className="block">
          <span className="ui-label">Outline colour</span>
          <input type="color" value={style.outlineColor ?? '#000000'} onChange={(e) => set({ outlineColor: e.target.value })} className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900" />
        </label>

        <label className="block">
          <span className="ui-label">
            Outline <span className="float-right text-slate-900 dark:text-white">{style.outline ?? 0}</span>
          </span>
          <input type="range" min={0} max={6} value={style.outline ?? 0} onChange={(e) => set({ outline: Number(e.target.value) })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">
            Shadow <span className="float-right text-slate-900 dark:text-white">{style.shadow ?? 0}</span>
          </span>
          <input type="range" min={0} max={6} value={style.shadow ?? 0} onChange={(e) => set({ shadow: Number(e.target.value) })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">Alignment</span>
          <select value={style.alignment ?? 2} onChange={(e) => set({ alignment: Number(e.target.value) })} className="ui-select">
            {ALIGNS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">
            X position <span className="float-right text-slate-900 dark:text-white">{Math.round((style.positionX ?? 0.5) * 100)}%</span>
          </span>
          <input type="range" min={0} max={100} value={Math.round((style.positionX ?? 0.5) * 100)} onChange={(e) => set({ positionX: Number(e.target.value) / 100 })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">
            Y position <span className="float-right text-slate-900 dark:text-white">{Math.round((style.positionY ?? 0.86) * 100)}%</span>
          </span>
          <input type="range" min={0} max={100} value={Math.round((style.positionY ?? 0.86) * 100)} onChange={(e) => set({ positionY: Number(e.target.value) / 100 })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">
            Line height <span className="float-right text-slate-900 dark:text-white">{style.lineHeight ?? 1.15}</span>
          </span>
          <input type="range" min={0.8} max={2} step={0.05} value={style.lineHeight ?? 1.15} onChange={(e) => set({ lineHeight: Number(e.target.value) })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">
            Letter spacing <span className="float-right text-slate-900 dark:text-white">{style.letterSpacing ?? 0}px</span>
          </span>
          <input type="range" min={0} max={8} value={style.letterSpacing ?? 0} onChange={(e) => set({ letterSpacing: Number(e.target.value) })} className="ui-range mt-2" />
        </label>

        <label className="block">
          <span className="ui-label">Entry animation</span>
          <select value={style.entryAnimation ?? 'none'} onChange={(e) => set({ entryAnimation: e.target.value as AnimMode })} className="ui-select">
            {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">Exit animation</span>
          <select value={style.exitAnimation ?? 'none'} onChange={(e) => set({ exitAnimation: e.target.value as AnimMode })} className="ui-select">
            {EXIT_ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">Word animation</span>
          <select value={style.wordAnimation ?? 'none'} onChange={(e) => set({ wordAnimation: e.target.value as AnimMode | 'none' })} className="ui-select">
            {WORD_ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="ui-label">
            Animation speed <span className="float-right text-slate-900 dark:text-white">{(style.animationSpeed ?? 1).toFixed(1)}×</span>
          </span>
          <input type="range" min={0.5} max={2} step={0.1} value={style.animationSpeed ?? 1} onChange={(e) => set({ animationSpeed: Number(e.target.value) })} className="ui-range mt-2" />
          <span className="mt-1 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">
            0.5× slow · 1× normal · 2× fast — applies to entry, word &amp; exit motion
          </span>
        </label>

        <label className="block">
          <span className="ui-label">
            Words per line <span className="float-right text-slate-900 dark:text-white">{style.maxWords && style.maxWords > 0 ? style.maxWords : 'All'}</span>
          </span>
          <input type="range" min={0} max={12} step={1} value={style.maxWords ?? 0} onChange={(e) => set({ maxWords: Number(e.target.value) })} className="ui-range mt-2" />
          <span className="mt-1 block text-[11px] leading-tight text-slate-400 dark:text-slate-500">
            0 = keep every word, otherwise only the first N words of each caption
          </span>
        </label>

        <label className="flex items-center gap-2 pt-5 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showBox}
            onChange={(e) => {
              const cur = style.backColor
              const visible = cur && cur.toLowerCase() !== '#000000' ? cur : 'rgba(0, 0, 0, 0.7)'
              set({ showBox: e.target.checked, backColor: e.target.checked ? visible : '#000000' })
            }}
            className="ui-checkbox"
          />
          Opaque box
        </label>

        <label className="block">
          <span className="ui-label">Box colour</span>
          <input
            type="color"
            value={showBox && style.backColor && /^#[0-9a-fA-F]{6}$/.test(style.backColor) ? style.backColor : '#000000'}
            onChange={(e) => set({ backColor: e.target.value })}
            disabled={!showBox}
            className="h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      </div>
    </div>
  )
}
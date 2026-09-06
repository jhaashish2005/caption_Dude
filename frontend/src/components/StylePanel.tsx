import type { AnimMode, BurnStyle } from '../types'

interface Props {
  style: BurnStyle
  onChange: (patch: Partial<BurnStyle>) => void
}

const FONTS = ['Arial', 'DejaVu Sans', 'Times New Roman', 'Courier New', 'Verdana', 'Georgia', 'Helvetica']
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
]
const ALIGNS: { value: number; label: string }[] = [
  { value: 2, label: 'Bottom center' },
  { value: 1, label: 'Bottom left' },
  { value: 3, label: 'Bottom right' },
  { value: 5, label: 'Middle center' },
  { value: 8, label: 'Top center' },
]

export default function StylePanel({ style, onChange }: Props) {
  const set = (patch: Partial<BurnStyle>) => onChange(patch)
  const showBox = style.showBox !== false && !!style.backColor

  return (
    <div className="rounded-xl border border-slate-200 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Caption style &amp; position</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">Applied live to the preview above</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Font</span>
          <select value={style.font || 'Arial'} onChange={(e) => set({ font: e.target.value })}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Size</span><span className="text-slate-900 dark:text-white">{style.fontSize ?? 34}px</span>
          </span>
          <input type="range" min={12} max={72} value={style.fontSize ?? 34}
            onChange={(e) => set({ fontSize: Number(e.target.value) })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Weight</span>
          <select value={style.fontWeight ?? (style.bold ? 'bold' : 'normal')}
            onChange={(e) => set({ fontWeight: e.target.value as BurnStyle['fontWeight'] })}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {WEIGHTS.map((w) => <option key={w.value as string} value={w.value as string}>{w.label}</option>)}
          </select>
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Text colour</span>
          <input type="color" value={style.primaryColor ?? '#FFFFFF'}
            onChange={(e) => set({ primaryColor: e.target.value })}
            className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Highlight colour</span>
          <input type="color" value={style.highlightColor ?? '#FFD400'}
            onChange={(e) => set({ highlightColor: e.target.value })}
            className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Outline colour</span>
          <input type="color" value={style.outlineColor ?? '#000000'}
            onChange={(e) => set({ outlineColor: e.target.value })}
            className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Outline</span><span className="text-slate-900 dark:text-white">{style.outline ?? 0}</span>
          </span>
          <input type="range" min={0} max={6} value={style.outline ?? 0}
            onChange={(e) => set({ outline: Number(e.target.value) })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Shadow</span><span className="text-slate-900 dark:text-white">{style.shadow ?? 0}</span>
          </span>
          <input type="range" min={0} max={6} value={style.shadow ?? 0}
            onChange={(e) => set({ shadow: Number(e.target.value) })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Alignment</span>
          <select value={style.alignment ?? 2} onChange={(e) => set({ alignment: Number(e.target.value) })}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {ALIGNS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>X position</span><span className="text-slate-900 dark:text-white">{Math.round((style.positionX ?? 0.5) * 100)}%</span>
          </span>
          <input type="range" min={0} max={100} value={Math.round((style.positionX ?? 0.5) * 100)}
            onChange={(e) => set({ positionX: Number(e.target.value) / 100 })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Y position</span><span className="text-slate-900 dark:text-white">{Math.round((style.positionY ?? 0.86) * 100)}%</span>
          </span>
          <input type="range" min={0} max={100} value={Math.round((style.positionY ?? 0.86) * 100)}
            onChange={(e) => set({ positionY: Number(e.target.value) / 100 })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Line height</span><span className="text-slate-900 dark:text-white">{style.lineHeight ?? 1.15}</span>
          </span>
          <input type="range" min={0.8} max={2} step={0.05} value={style.lineHeight ?? 1.15}
            onChange={(e) => set({ lineHeight: Number(e.target.value) })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 flex justify-between text-slate-600 dark:text-slate-300">
            <span>Letter spacing</span><span className="text-slate-900 dark:text-white">{style.letterSpacing ?? 0}px</span>
          </span>
          <input type="range" min={0} max={8} value={style.letterSpacing ?? 0}
            onChange={(e) => set({ letterSpacing: Number(e.target.value) })} className="w-full accent-violet-500" />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Entry animation</span>
          <select value={style.entryAnimation ?? 'none'} onChange={(e) => set({ entryAnimation: e.target.value as AnimMode })}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Word animation</span>
          <select value={style.wordAnimation ?? 'none'} onChange={(e) => set({ wordAnimation: e.target.value as AnimMode | 'none' })}
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            {ANIMS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={showBox} onChange={(e) => {
            const cur = style.backColor
            const visible = cur && cur.toLowerCase() !== '#000000' ? cur : 'rgba(0, 0, 0, 0.7)'
            set({ showBox: e.target.checked, backColor: e.target.checked ? visible : '#000000' })
          }}
            className="accent-violet-500" />
          Opaque box behind text
        </label>

        <label className="block text-xs">
          <span className="mb-1 block text-slate-600 dark:text-slate-300">Box colour</span>
          <input type="color" value={showBox && style.backColor && /^#[0-9a-fA-F]{6}$/.test(style.backColor) ? style.backColor : '#000000'}
            onChange={(e) => set({ backColor: e.target.value })}
            disabled={!showBox}
            className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 disabled:opacity-40" />
        </label>
      </div>
    </div>
  )
}

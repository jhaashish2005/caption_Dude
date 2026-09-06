import { useState } from 'react'
import type { BurnStyle } from '../types'

interface Props {
  onBurn: (style: BurnStyle) => void
  onCancel: () => void
}

interface Preset {
  name: string
  style: Partial<BurnStyle>
}

const FONTS = [
  'Arial',
  'Arial Black',
  'DejaVu Sans',
  'Impact',
  'Comic Sans MS',
  'Georgia',
  'Times New Roman',
  'Verdana',
]

const PRESETS: Preset[] = [
  {
    name: 'Classic',
    style: {
      template: 'classic',
      font: 'Arial',
      primaryColor: '#FFFFFF',
      highlightColor: '#FFD400',
      inactiveColor: '#D4D4D8',
      outlineColor: '#000000',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 2,
      shadow: 0,
    },
  },
  {
    name: 'MrBeast',
    style: {
      template: 'mrbeast',
      font: 'Arial Black',
      primaryColor: '#FFD400',
      highlightColor: '#FFB300',
      inactiveColor: '#EEE9C8',
      outlineColor: '#000000',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 4,
      shadow: 0,
      textCase: 'uppercase',
    },
  },
  {
    name: 'Hormozi',
    style: {
      template: 'hormozi',
      font: 'Arial',
      primaryColor: '#FFFFFF',
      highlightColor: '#FFD400',
      inactiveColor: '#B3B3B3',
      outlineColor: '#000000',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 3,
      shadow: 0,
      textCase: 'uppercase',
    },
  },
  {
    name: 'Iman Gadzhi',
    style: {
      template: 'imangadzhi',
      font: 'DejaVu Sans',
      primaryColor: '#FFFFFF',
      highlightColor: '#FFD400',
      inactiveColor: '#E2E8F0',
      outlineColor: '#1E293B',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 2,
      shadow: 1,
    },
  },
  {
    name: 'Ali Abdaal',
    style: {
      template: 'aliabdaal',
      font: 'DejaVu Sans',
      primaryColor: '#FFFFFF',
      highlightColor: '#38BDF8',
      inactiveColor: '#CBD5E1',
      outlineColor: '#334155',
      backColor: '#0F172A',
      fontWeight: 'bold',
      outline: 1,
      shadow: 1,
    },
  },
  {
    name: 'Devin Jatho',
    style: {
      template: 'devinjatho',
      font: 'Arial',
      primaryColor: '#F8FAFC',
      highlightColor: '#FCA5A5',
      inactiveColor: '#CBD5E1',
      outlineColor: '#000000',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 3,
      shadow: 0,
    },
  },
  {
    name: 'Editing School',
    style: {
      template: 'editingschool',
      font: 'Arial',
      primaryColor: '#FFFFFF',
      highlightColor: '#A78BFA',
      inactiveColor: '#BCBCBC',
      outlineColor: '#7C3AED',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 3,
      shadow: 0,
    },
  },
  {
    name: 'Raj Shamani',
    style: {
      template: 'rajshamani',
      font: 'DejaVu Sans',
      primaryColor: '#FFFFFF',
      highlightColor: '#FBBF24',
      inactiveColor: '#CBD5E1',
      outlineColor: '#1E293B',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 2,
      shadow: 2,
    },
  },
  {
    name: 'Varun Mayya',
    style: {
      template: 'varunmayya',
      font: 'Arial',
      primaryColor: '#F1F5F9',
      highlightColor: '#60A5FA',
      inactiveColor: '#CBD5E1',
      outlineColor: '#0F172A',
      backColor: '#000000',
      fontWeight: 'normal',
      outline: 2,
      shadow: 1,
    },
  },
  {
    name: 'Mumbai',
    style: {
      template: 'mumbai',
      font: 'DejaVu Sans',
      primaryColor: '#FFD700',
      highlightColor: '#FCA5A5',
      inactiveColor: '#FDE68A',
      outlineColor: '#B91C1C',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 3,
      shadow: 1,
    },
  },
  {
    name: 'Neon Pop',
    style: {
      template: 'neon',
      font: 'Arial',
      primaryColor: '#FF2E63',
      highlightColor: '#F472B6',
      inactiveColor: '#FDA4AF',
      outlineColor: '#000000',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 4,
      shadow: 0,
    },
  },
  {
    name: 'Retro',
    style: {
      template: 'retro',
      font: 'Times New Roman',
      primaryColor: '#F5D97B',
      highlightColor: '#FBBF24',
      inactiveColor: '#E7D8A0',
      outlineColor: '#4A2C2A',
      backColor: '#000000',
      fontWeight: 'bold',
      outline: 2,
      shadow: 2,
    },
  },
]

const DEFAULTS = {
  font: 'Arial',
  fontSize: 34,
  primaryColor: '#FFFFFF',
  outlineColor: '#000000',
  backColor: '#000000',
  fontWeight: 'bold',
  outline: 2,
  shadow: 0,
  alignment: 2,
  positionX: 0.5,
  positionY: 0.86,
  lineHeight: 1.15,
  letterSpacing: 0,
  showBox: false,
  entryAnimation: 'pop',
  exitAnimation: 'fade',
  wordAnimation: 'fade',
  wordBehavior: 'active-highlight',
  animationDuration: 280,
  template: 'classic',
  textCase: 'none',
} satisfies BurnStyle

export default function BurnStylePanel({ onBurn, onCancel }: Props) {
  const [preset, setPreset] = useState<string>('MrBeast')
  const [font, setFont] = useState('Arial')
  const [fontSize, setFontSize] = useState(34)
  const [primaryColor, setPrimaryColor] = useState('#FFFFFF')
  const [highlightColor, setHighlightColor] = useState('#FFD400')
  const [outlineColor, setOutlineColor] = useState('#000000')
  const [backColor, setBackColor] = useState('#000000')
  const [outline, setOutline] = useState(2)
  const [shadow, setShadow] = useState(0)
  const [bold, setBold] = useState(true)
  const [showBox, setShowBox] = useState(false)
  const [alignment, setAlignment] = useState(2)
  const [textCase, setTextCase] = useState<'none' | 'uppercase' | 'lowercase' | 'capitalize'>('none')

  const applyPreset = (p: Preset) => {
    setPreset(p.name)
    setFont(p.style.font ?? DEFAULTS.font)
    setFontSize(DEFAULTS.fontSize)
    setPrimaryColor(p.style.primaryColor ?? DEFAULTS.primaryColor)
    setHighlightColor(p.style.highlightColor ?? '#FFD400')
    setOutlineColor(p.style.outlineColor ?? DEFAULTS.outlineColor)
    setBackColor(p.style.backColor ?? DEFAULTS.backColor)
    setOutline(p.style.outline ?? DEFAULTS.outline)
    setShadow(p.style.shadow ?? DEFAULTS.shadow)
    setBold((p.style.fontWeight ?? 'bold') === 'bold')
    setShowBox(p.style.showBox ?? false)
    setAlignment(DEFAULTS.alignment)
    setTextCase(p.style.textCase ?? 'none')
  }

  const buildStyle = (): BurnStyle => ({
    ...DEFAULTS,
    template: PRESETS.find((p) => p.name === preset)?.style.template ?? 'classic',
    font,
    fontSize,
    primaryColor,
    highlightColor,
    outlineColor,
    backColor,
    fontWeight: bold ? 'bold' : 'normal',
    outline,
    shadow,
    showBox,
    alignment,
    textCase,
  })

  const previewBox = backColor === '#000000' ? 'rgba(0, 0, 0, 0.7)' : backColor

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/80 p-5 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Burn-in video</h3>
        <button
          onClick={onCancel}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Close
        </button>
      </div>

      {/* Live preview */}
      <div className="mb-5 flex h-40 items-center justify-center overflow-hidden rounded-xl bg-black px-6">
        <span
          className="max-w-full text-center"
          style={{
            fontFamily: font,
            fontSize: `${fontSize}px`,
            color: primaryColor,
            fontWeight: bold ? 'bold' : 'normal',
            background: showBox ? previewBox : undefined,
            padding: showBox ? '4px 10px' : undefined,
            borderRadius: showBox ? '8px' : undefined,
            letterSpacing: `${DEFAULTS.letterSpacing}px`,
            lineHeight: DEFAULTS.lineHeight,
            textShadow: shadow > 0 ? `${shadow}px ${shadow}px 0px ${outlineColor}` : undefined,
            WebkitTextStroke: outline > 0 ? `${Math.min(2, outline)}px ${outlineColor}` : undefined,
            textTransform: textCase,
          }}
        >
          Style looks sick!
        </span>
      </div>

      {/* Presets */}
      <div className="mb-5">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Quick presets
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => applyPreset(p)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                preset === p.name
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Font</span>
          <select
            value={font}
            onChange={(e) => setFont(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {FONTS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Size</span>
          <input
            type="number"
            min={16}
            max={96}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Text color</span>
          <input
            type="color"
            value={primaryColor}
            onChange={(e) => setPrimaryColor(e.target.value)}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Highlight color</span>
          <input
            type="color"
            value={highlightColor}
            onChange={(e) => setHighlightColor(e.target.value)}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Outline color</span>
          <input
            type="color"
            value={outlineColor}
            onChange={(e) => setOutlineColor(e.target.value)}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Back box color</span>
          <input
            type="color"
            value={backColor}
            onChange={(e) => setBackColor(e.target.value)}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <div className="flex items-end gap-3">
          <label className="flex-1 block">
            <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Outline</span>
            <input
              type="range"
              min={0}
              max={6}
              value={outline}
              onChange={(e) => setOutline(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <span className="w-8 pb-1 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{outline}</span>
        </div>

        <div className="flex items-end gap-3">
          <label className="flex-1 block">
            <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Shadow</span>
            <input
              type="range"
              min={0}
              max={8}
              value={shadow}
              onChange={(e) => setShadow(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <span className="w-8 pb-1 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{shadow}</span>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Text case</span>
          <select
            value={textCase}
            onChange={(e) => setTextCase(e.target.value as typeof textCase)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="none">As-is</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="lowercase">lowercase</option>
            <option value="capitalize">Capitalize</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">Position</span>
          <select
            value={alignment}
            onChange={(e) => setAlignment(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value={1}>Bottom left</option>
            <option value={2}>Bottom center</option>
            <option value={3}>Bottom right</option>
            <option value={4}>Middle left</option>
            <option value={5}>Middle center</option>
            <option value={8}>Top left</option>
            <option value={9}>Top center</option>
            <option value={10}>Top right</option>
          </select>
        </label>
      </div>

      {/* Toggles */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => setBold((b) => !b)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            bold
              ? 'bg-violet-600 text-white'
              : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'
          }`}
        >
          Bold
        </button>
        <button
          onClick={() => setShowBox((s) => !s)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            showBox
              ? 'bg-violet-600 text-white'
              : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'
          }`}
        >
          Back box
        </button>
      </div>

      {/* Actions */}
      <div className="mt-5 flex gap-2">
        <button
          onClick={() => onBurn(buildStyle())}
          className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-emerald-900/30 hover:from-emerald-500 hover:to-teal-500"
        >
          Burn into video
        </button>
        <button
          onClick={onCancel}
          className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
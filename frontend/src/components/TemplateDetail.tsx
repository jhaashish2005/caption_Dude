import type { BurnStyle } from '../types'

export interface TemplateData {
  name: string
  preview: string
  desc: string
  bestFor: string
  customizable: 'Full' | 'Partial'
  tags: string[]
  features: string[]
  style: Partial<BurnStyle>
}

interface Props {
  template: TemplateData
  onClose: () => void
  onTryVideo: (t: TemplateData) => void
}

export default function TemplateDetail({ template, onClose, onTryVideo }: Props) {
  const previewBox =
    template.style.backColor && template.style.backColor !== '#000000'
      ? template.style.backColor
      : 'rgba(0, 0, 0, 0.7)'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Preview banner */}
        <div className="flex h-36 items-center justify-center bg-black px-6">
          <span
            className="rounded px-3 py-1 text-center"
            style={{
              fontFamily: template.style.font,
              fontSize: '26px',
              color: template.style.primaryColor,
              fontWeight: template.style.fontWeight === 'normal' ? 'normal' : 'bold',
              background: template.style.showBox ? previewBox : undefined,
              textShadow: template.style.shadow
                ? `${template.style.shadow}px ${template.style.shadow}px 0px ${template.style.outlineColor}`
                : undefined,
              WebkitTextStroke:
                template.style.outline && template.style.outline > 0
                  ? `${Math.min(2, template.style.outline)}px ${template.style.outlineColor}`
                  : undefined,
            }}
          >
            {template.preview}
          </span>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{template.name}</h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                template.customizable === 'Full'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
              }`}
            >
              {template.customizable}
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{template.desc}</p>

          <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-300">
            Best for
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{template.bestFor}</p>

          <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-300">
            Features
          </div>
          <ul className="mt-1 space-y-1">
            {template.features.map((f, i) => (
              <li key={i} className="flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                <span className="mt-0.5 text-emerald-500">✓</span>
                {f}
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-1">
            {template.tags.map((tag) => (
              <span
                key={tag}
                className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] text-violet-600 dark:bg-violet-950/40 dark:text-violet-300"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="mt-5 flex gap-2">
            <button
              onClick={() => onTryVideo(template)}
              className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-600/30 hover:from-violet-500 hover:to-fuchsia-500"
            >
              Try it on your video →
            </button>
            <button
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
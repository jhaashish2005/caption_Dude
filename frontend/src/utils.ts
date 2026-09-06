export function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) seconds = 0
  const ms = Math.round(seconds * 1000)
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const mm = ms % 1000
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}.${String(mm).padStart(3, '0')}`
}

export function parseTime(text: string): number | null {
  const m = text.trim().match(/^(\d+):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/)
  if (!m) return null
  const ms = parseInt((m[4] || '0').padEnd(3, '0'), 10)
  return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10) + ms / 1000
}

export function secondsToMs(seconds: number): number {
  return Math.round(seconds * 1000)
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'uploaded':
      return 'Uploaded'
    case 'processing':
      return 'Processing'
    case 'ready':
      return 'Ready'
    case 'transcribed':
      return 'Ready'
    case 'error':
      return 'Error'
    default:
      return status
  }
}

const LANG_NAMES: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu',
  mr: 'Marathi', gu: 'Gujarati', pa: 'Punjabi', ur: 'Urdu', ne: 'Nepali',
  kn: 'Kannada', ml: 'Malayalam', or: 'Odia', as: 'Assamese', ks: 'Kashmiri',
  sd: 'Sindhi', ps: 'Pashto', ms: 'Malay', fa: 'Persian', ar: 'Arabic',
  auto: 'Auto',
}

export const LANGUAGES: { code: string; name: string }[] = [
  { code: 'auto', name: 'Auto-detect' },
  { code: 'hi', name: 'Hindi' },
  { code: 'en', name: 'English' },
  { code: 'bn', name: 'Bengali' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'mr', name: 'Marathi' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'ur', name: 'Urdu' },
  { code: 'ne', name: 'Nepali' },
  { code: 'kn', name: 'Kannada' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'or', name: 'Odia' },
  { code: 'as', name: 'Assamese' },
  { code: 'ks', name: 'Kashmiri' },
  { code: 'sd', name: 'Sindhi' },
  { code: 'ps', name: 'Pashto' },
  { code: 'ms', name: 'Malay' },
  { code: 'fa', name: 'Persian' },
  { code: 'ar', name: 'Arabic' },
]

export function langLabel(lang?: string | null): string {
  return (lang && LANG_NAMES[lang]) || lang || 'language…'
}

import { useState } from 'react'
import { useTheme } from '../theme'

interface NavbarProps {
  videoCount: number
  processingCount: number
  onLogoClick: () => void
}

export default function Navbar({ videoCount, processingCount, onLogoClick }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button onClick={onLogoClick} className="group flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 font-black text-white shadow-lg shadow-violet-500/30 transition-transform group-hover:scale-105">
            <span className="text-lg">🎬</span>
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            SyncCaption<span className="bg-gradient-to-r from-violet-500 to-fuchsia-500 bg-clip-text text-transparent"> AI</span>
          </span>
        </button>

        <nav className="hidden items-center gap-6 text-sm text-slate-600 md:flex dark:text-slate-300">
          <button onClick={onLogoClick} className="transition hover:text-violet-600 dark:hover:text-white">Library</button>
          <a href="#templates" className="transition hover:text-violet-600 dark:hover:text-white">Templates</a>
          <a href="#features" className="transition hover:text-violet-600 dark:hover:text-white">Features</a>
          <a href="#how" className="transition hover:text-violet-600 dark:hover:text-white">How it works</a>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>{videoCount} videos</span>
          </div>
          {processingCount > 0 && (
            <span className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-300">
              <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              {processingCount} processing
            </span>
          )}
          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition hover:scale-110 hover:text-violet-600 dark:border-white/10 dark:bg-white/5 dark:text-amber-300 dark:hover:text-amber-200"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>

        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden dark:border-white/10 dark:text-slate-300"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white/95 px-4 py-3 md:hidden dark:border-white/10 dark:bg-slate-950/95">
          <div className="flex flex-col gap-3 text-sm text-slate-700 dark:text-slate-200">
            <button onClick={() => { onLogoClick(); setMenuOpen(false) }} className="text-left hover:text-violet-600 dark:hover:text-white">Library</button>
            <a href="#templates" onClick={() => setMenuOpen(false)} className="hover:text-violet-600 dark:hover:text-white">Templates</a>
            <a href="#features" onClick={() => setMenuOpen(false)} className="hover:text-violet-600 dark:hover:text-white">Features</a>
            <a href="#how" onClick={() => setMenuOpen(false)} className="hover:text-violet-600 dark:hover:text-white">How it works</a>
            <button onClick={toggleTheme} className="flex items-center gap-2 text-left hover:text-violet-600 dark:hover:text-white">
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> {videoCount} videos
              {processingCount > 0 && <span className="text-amber-500 dark:text-amber-300">· {processingCount} processing</span>}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

function SunIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="4" />
      <path strokeLinecap="round" d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

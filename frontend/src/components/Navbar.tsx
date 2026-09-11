import { useState } from 'react'
import { useTheme } from '../theme'
import Logo from './Logo'

interface NavbarProps {
  videoCount: number
  processingCount: number
  onLogoClick: () => void
  libraryHref?: string
}

export default function Navbar({ videoCount, processingCount, onLogoClick, libraryHref }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5E2]/60 bg-[#FAFAFA]/80 backdrop-blur-xl dark:border-[#222222]/60 dark:bg-[#0D0D0D]/80">
      <div className="ui-container flex h-16 items-center justify-between">
        {/* Logo */}
        <button onClick={onLogoClick} className="group flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center">
            <Logo className="h-8 w-8 transition group-hover:opacity-90" />
          </span>
          <span className="text-base font-bold tracking-tight text-[rgb(41,41,41)] dark:text-white">
            CaptionDude
          </span>
        </button>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 text-sm md:flex">
          {libraryHref
            ? <a href={libraryHref} className="rounded-lg px-3 py-1.5 font-medium text-accent-400 transition hover:bg-accent-400/10">Library</a>
            : <button onClick={onLogoClick} className="rounded-lg px-3 py-1.5 font-medium text-accent-400 transition hover:bg-accent-400/10">Library</button>}
          <a href="#templates" className="rounded-lg px-3 py-1.5 font-medium text-[#666666] transition hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white">Templates</a>
          <a href="#features" className="rounded-lg px-3 py-1.5 font-medium text-[#666666] transition hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white">Features</a>
          <a href="#testimonials" className="rounded-lg px-3 py-1.5 font-medium text-[#666666] transition hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white">Testimonials</a>
          <a href="#faq" className="rounded-lg px-3 py-1.5 font-medium text-[#666666] transition hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white">FAQ</a>
        </nav>

        {/* Desktop right */}
        <div className="hidden items-center gap-3 md:flex">
          {processingCount > 0 && (
            <span className="ui-badge ui-badge--warning">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
              {processingCount} processing
            </span>
          )}
          <span className="ui-badge ui-badge--neutral">
            {videoCount} video{videoCount !== 1 ? 's' : ''}
          </span>
          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#666666] transition hover:bg-[#F0F0F0] hover:text-[rgb(41,41,41)] dark:text-[#888888] dark:hover:bg-[#1A1A1A] dark:hover:text-white"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          {libraryHref
            ? <a href={libraryHref} className="ui-btn ui-btn--primary ui-btn--sm">Get started</a>
            : <a href="#try" className="ui-btn ui-btn--primary ui-btn--sm">Get started</a>}
        </div>

        {/* Mobile hamburger */}
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#666666] transition hover:bg-[#F0F0F0] dark:text-[#888888] dark:hover:bg-[#1A1A1A] md:hidden"
          aria-label="Toggle menu"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {menuOpen
              ? <path d="M18 6L6 18M6 6l12 12" />
              : <><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></>
            }
          </svg>
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="border-t border-[#E5E5E2] bg-[#FAFAFA] px-4 py-3 md:hidden dark:border-[#222222] dark:bg-[#0D0D0D]">
          <div className="flex flex-col gap-1 text-sm">
            {libraryHref
              ? <a href={libraryHref} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 font-medium text-accent-400">Library</a>
              : <button onClick={() => { onLogoClick(); setMenuOpen(false) }} className="rounded-lg px-3 py-2 text-left font-medium text-accent-400">Library</button>}
            <a href="#templates" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 font-medium text-[#666666] dark:text-[#888888]">Templates</a>
            <a href="#features" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 font-medium text-[#666666] dark:text-[#888888]">Features</a>
            <a href="#testimonials" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 font-medium text-[#666666] dark:text-[#888888]">Testimonials</a>
            <a href="#faq" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 font-medium text-[#666666] dark:text-[#888888]">FAQ</a>
            <div className="my-2 h-px bg-[#E5E5E2] dark:bg-[#222222]" />
            <div className="flex items-center gap-3 px-3 py-2">
              <button onClick={() => { toggleTheme(); setMenuOpen(false) }} className="flex items-center gap-2 text-[#666666] dark:text-[#888888]">
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
              <span className="text-xs text-[#999999]">{videoCount} video{videoCount !== 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}

function SunIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4"/>
      <path d="M12 2v2"/><path d="M12 20v2"/>
      <path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>
      <path d="M2 12h2"/><path d="M20 12h2"/>
      <path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
    </svg>
  )
}

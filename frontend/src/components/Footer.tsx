import Logo from './Logo'

export default function Footer() {
  return (
    <footer className="border-t border-[#E5E5E2] bg-[#F5F5F5] dark:border-[#222222] dark:bg-[#0A0A0A]">
      <div className="ui-container py-12">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2">
              <Logo className="h-8 w-8" />
              <span className="text-base font-bold text-[rgb(41,41,41)] dark:text-white">CaptionDude</span>
            </div>
            <p className="ui-muted mt-3 text-sm leading-relaxed">
              Word-level synced captions in 20+ languages — export as SRT, VTT or burned-in video. Make every word move.
            </p>
          </div>

          {/* Sitemap */}
          <div>
            <p className="text-sm font-semibold text-[rgb(41,41,41)] dark:text-white">Sitemap</p>
            <ul className="mt-3 space-y-2">
              <li><a href="#templates" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">Templates</a></li>
              <li><a href="#features" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">Features</a></li>
              <li><a href="#testimonials" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">Testimonials</a></li>
              <li><a href="#faq" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">FAQ</a></li>
              <li><a href="#try" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">Get Started</a></li>
            </ul>
          </div>

          {/* Export formats */}
          <div>
            <p className="text-sm font-semibold text-[rgb(41,41,41)] dark:text-white">Export</p>
            <ul className="mt-3 space-y-2">
              <li><span className="text-sm text-[#666666] dark:text-[#888888]">SRT / WebVTT subtitles</span></li>
              <li><span className="text-sm text-[#666666] dark:text-[#888888]">Plain text / Markdown</span></li>
              <li><span className="text-sm text-[#666666] dark:text-[#888888]">DOCX transcript</span></li>
              <li><span className="text-sm text-[#666666] dark:text-[#888888]">Burned-in MP4 video</span></li>
            </ul>
          </div>

          {/* Connect */}
          <div>
            <p className="text-sm font-semibold text-[rgb(41,41,41)] dark:text-white">Connect</p>
            <ul className="mt-3 space-y-2">
              <li>
                <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">
                  GitHub
                </a>
              </li>
              <li>
                <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-sm text-[#666666] transition hover:text-accent-400 dark:text-[#888888] dark:hover:text-accent-300">
                  Report an issue
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E5E5E2] pt-6 sm:flex-row dark:border-[#222222]">
          <p className="text-xs text-[#999999]">CaptionDude &middot; Built for creators, by creators.</p>
          <p className="text-xs text-[#999999]">Runs locally &middot; Your videos never leave your machine.</p>
        </div>
      </div>
    </footer>
  )
}

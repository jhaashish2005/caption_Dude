export default function Footer() {
  return (
    <footer className="border-t border-slate-200 py-8 dark:border-white/10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 text-center sm:px-6">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          SyncCaption<span className="text-violet-500 dark:text-violet-400"> AI</span>
        </p>
        <p className="text-xs text-slate-500">
          Auto-sync captions for your videos — English, Hindi & more.
        </p>
      </div>
    </footer>
  )
}

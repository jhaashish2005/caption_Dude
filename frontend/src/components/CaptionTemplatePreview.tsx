import { useEffect, useMemo, useRef, useState } from 'react'
import type { CaptionTemplate } from '../types'
import StyledCaption from './StyledCaption'

interface Props {
  template: CaptionTemplate
  videoSrc: string
  isActive: boolean
  onActivate: () => void
  onDeactivate: () => void
}

const PREVIEW_SECONDS = 9
const HOLD_END = PREVIEW_SECONDS - 0.6
const WORD_GAP = 0.8

export default function CaptionTemplatePreview({
  template,
  videoSrc,
  isActive,
  onActivate,
  onDeactivate,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const rafRef = useRef<number | null>(null)
  const cycleRef = useRef(0)
  const wasActive = useRef(false)

  const [muted, setMuted] = useState(true)
  const [current, setCurrent] = useState(0.05)
  const [box, setBox] = useState({ w: 320, h: 180 })

  // Track the real preview canvas size so captions scale like a real editor.
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect
      if (r && r.width > 0 && r.height > 0) setBox({ w: r.width, h: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const text = (template.preview || 'THIS IS HOW YOUR CAPTION LOOKS').trim()
  const words = useMemo(
    () =>
      text
        .split(/\s+/)
        .filter(Boolean)
        .map((w, i) => ({ word: w, start: i * WORD_GAP, end: (i + 1) * WORD_GAP })),
    [text],
  )
  const cue = useMemo(() => ({ start: 0, end: PREVIEW_SECONDS, text, words }), [text, words])
  const animEnd = words.length * WORD_GAP

  // Keep the video element's muted property in sync with user choice.
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted
  }, [muted])

  // Activate / deactivate: start or stop the muted video from 0.
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (isActive && !wasActive.current) {
      wasActive.current = true
      cycleRef.current = 0
      try { video.currentTime = 0 } catch { /* ignore */ }
      video.muted = muted
      setCurrent(0.05)
      const p = video.play()
      if (p) p.catch(() => {
        // Autoplay with sound may be blocked without a fresh user gesture.
        // Fall back to muted and retry so the preview still plays.
        if (!muted) {
          setMuted(true)
          video.muted = true
          video.play().catch(() => { /* ignore */ })
        }
      })
    } else if (!isActive && wasActive.current) {
      wasActive.current = false
      try { video.pause() } catch { /* ignore */ }
      try { video.currentTime = 0 } catch { /* ignore */ }
      setCurrent(0.05)
    }
  }, [isActive, muted])

  // 9-second caption walk-through, synchronized to the video's position.
  useEffect(() => {
    const video = videoRef.current
    if (!isActive || !video) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCurrent(0.05)
      return
    }

    let lastCt = 0
    let cycle = 0
    const tick = () => {
      const ct = video.currentTime
      // Detect the 9s loop wrap and re-trigger the caption cycle.
      if (ct < lastCt - 0.5) {
        cycle += 1
        cycleRef.current = cycle
        setCurrent(0)
      } else {
        // Words light up one at a time, hold the last one, then clear.
        const c = ct < animEnd ? ct : ct < HOLD_END ? animEnd - 0.02 : ct
        setCurrent(c)
      }
      lastCt = ct
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [isActive, animEnd])

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
  }, [])

  const handlePreviewClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    // Touch devices have no hover — tapping the preview toggles playback.
    if (window.matchMedia('(pointer: coarse)').matches) {
      if (isActive) onDeactivate()
      else onActivate()
    }
  }

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation()
    setMuted((m) => !m)
  }

  return (
    <div
      ref={boxRef}
      className="relative aspect-video w-full select-none overflow-hidden rounded-lg bg-slate-900"
      onClick={handlePreviewClick}
    >
      <video
        ref={videoRef}
        src={videoSrc}
        muted
        playsInline
        loop
        preload="metadata"
        controls={false}
        disablePictureInPicture
        controlsList="nodownload noremoteplayback noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        className="h-full w-full object-cover bg-slate-900"
      />

      {/* faint bottom scrim for mute-button contrast only */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/15 to-transparent" />

      <StyledCaption
        key={cycleRef.current}
        cue={cue}
        current={current}
        width={box.w}
        height={box.h}
        style={template.style}
      />

      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? 'Unmute template preview sound' : 'Mute template preview sound'}
        title={muted ? 'Unmute' : 'Mute'}
        className="absolute bottom-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-500"
      >
        {muted ? <VolumeXIcon className="h-3.5 w-3.5" /> : <Volume2Icon className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function VolumeXIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="22" y1="9" x2="16" y2="15" /><line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  )
}

function Volume2Icon({ className }: { className?: string }) {
  return (
    <svg className={className ?? 'h-3.5 w-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  )
}
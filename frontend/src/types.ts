export interface Word {
  word: string
  start: number
  end: number
}

export interface Cue {
  start: number
  end: number
  text: string
  words?: Word[]
}

export interface CaptionSetMeta {
  id: number
  kind: string
  source: string
  created_at: string
}

export type CanvasMode = 'auto' | 'manual'

export interface VideoCanvas {
  mode: CanvasMode
  aspectRatio: string
}

export interface Video {
  id: string
  original_name: string
  status: string
  stage?: string | null
  progress?: number
  error?: string | null
  language?: string | null
  duration?: number | null
  width?: number | null
  height?: number | null
  aspectRatio?: string | null
  orientation?: 'landscape' | 'portrait' | 'square' | null
  canvas?: VideoCanvas | null
  thumbnail_url?: string | null
  video_url?: string
  is_burned?: boolean
  source_video_id?: string | null
  caption_sets?: CaptionSetMeta[]
  created_at: string
}

export type PipelineStatus =
  | 'uploaded'
  | 'processing'
  | 'ready'
  | 'transcribed'
  | 'error'

export type AnimMode =
  | 'none'
  | 'pop'
  | 'fade'
  | 'slide-up'
  | 'slide-out'
  | 'bounce'
  | 'zoom-out'
  | 'zoom'
  | 'slam'
  | 'blur-in'
  | 'kinetic-slam'
  | 'weight'
  | 'karaoke'
  | 'highlight'

export type TextCase = 'none' | 'uppercase' | 'lowercase' | 'capitalize'

export type WordBehavior = 'none' | 'active-highlight' | 'emphasis' | 'alternate'

export type WordBoxMode = 'none' | 'pill' | 'bubble' | 'marker'

/**
 * Optional speech-synced behaviour layered on top of any template. Each style
 * maps to a word-behavior + word-animation recipe in shared/sync_styles.json
 * (the same file the ASS export reads), so the preview and burn stay in sync.
 * 'default' keeps the template's own behavior untouched.
 */
export type CaptionSyncStyle =
  | 'default'
  | 'word-sync'
  | 'sentence-highlight'
  | 'phrase-pop'
  | 'karaoke-sweep'
  | 'focus-word'
  | 'progressive-line'
  | 'word-emphasis'
  | 'beat-sync'

export interface BurnStyle {
  font?: string
  fontSize?: number
  primaryColor?: string
  highlightColor?: string
  inactiveColor?: string
  outlineColor?: string
  backColor?: string
  shadowColor?: string
  outline?: number
  shadow?: number
  bold?: boolean
  fontWeight?: 'normal' | 'bold' | 'black' | 'light'
  textCase?: TextCase
  letterSpacing?: number
  lineHeight?: number
  alignment?: number
  positionX?: number
  positionY?: number
  maxLines?: number
  maxWords?: number
  showBox?: boolean
  wordBehavior?: WordBehavior
  syncStyle?: CaptionSyncStyle
  entryAnimation?: AnimMode
  exitAnimation?: AnimMode
  wordAnimation?: AnimMode
  animationDuration?: number
  animationSpeed?: number
  template?: string
  wordBox?: WordBoxMode
  boxColor?: string
  boxActiveColor?: string
  boxRadius?: number
  boxPadX?: number
  boxPadY?: number
  markerTextColor?: string
  secondaryColor?: string
  glow?: boolean
  glowColor?: string
}

export interface CaptionTemplate {
  id: string
  name: string
  description: string
  preview: string
  bestFor: string
  customizable: 'Full' | 'Partial'
  tags: string[]
  features: string[]
  style: BurnStyle
  isCustom: boolean
  createdAt: string
}

export type TemplateInput = Omit<CaptionTemplate, 'id' | 'createdAt' | 'isCustom'> & {
  isCustom?: boolean
}

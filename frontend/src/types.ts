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

export interface Video {
  id: string
  original_name: string
  status: string
  stage?: string | null
  progress?: number
  error?: string | null
  language?: string | null
  duration?: number | null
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

export type AnimMode = 'none' | 'pop' | 'fade' | 'slide-up' | 'bounce'

export type TextCase = 'none' | 'uppercase' | 'lowercase' | 'capitalize'

export type WordBehavior = 'none' | 'active-highlight' | 'emphasis'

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
  entryAnimation?: AnimMode
  exitAnimation?: AnimMode
  wordAnimation?: AnimMode
  animationDuration?: number
  template?: string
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

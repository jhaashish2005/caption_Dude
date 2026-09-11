import type { BurnStyle, CaptionTemplate, Cue, TemplateInput, Video } from './types'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = body.detail || detail
    } catch {
      /* ignore */
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  listVideos: () => request<Video[]>('/api/videos'),

  getVideo: (id: string) => request<Video>(`/api/videos/${id}`),

  uploadVideo: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Video>('/api/videos', { method: 'POST', body: form })
  },

  transcribe: (id: string, language?: string, enhance?: string, emojis?: boolean) => {
    const params = new URLSearchParams()
    if (language) params.set('language', language)
    if (enhance) params.set('enhance', enhance)
    if (emojis !== undefined) params.set('emojis', String(emojis))
    const qs = params.toString()
    return request<{ status: string }>(
      `/api/videos/${id}/transcribe${qs ? `?${qs}` : ''}`,
      { method: 'POST' },
    )
  },

  importCaptions: (id: string, content: string, strategy: string, language?: string) => {
    const form = new FormData()
    form.append('content', content)
    form.append('strategy', strategy)
    if (language) form.append('language', language)
    return request<{ status: string }>(`/api/videos/${id}/import`, {
      method: 'POST',
      body: form,
    })
  },

  getCaptions: (id: string) =>
    request<{ cues: Cue[] }>(`/api/videos/${id}/captions`),

  translate: (id: string, target = 'en', language?: string) => {
    const params = new URLSearchParams({ target })
    if (language) params.set('language', language)
    return request<{ status: string; cues: Cue[] }>(
      `/api/videos/${id}/translate?${params.toString()}`,
      { method: 'POST' },
    )
  },

  saveCaptions: (id: string, cues: Cue[]) =>
    request<{ cues: Cue[] }>(`/api/videos/${id}/captions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cues),
    }),

  burn: (id: string, style?: BurnStyle) =>
    request<{ status: string; burn_url: string; file?: string }>(
      `/api/videos/${id}/burn`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(style ?? {}) },
    ),

  deleteVideo: (id: string) =>
    request<{ status: string }>(`/api/videos/${id}`, { method: 'DELETE' }),

  setCanvas: (id: string, canvas: { mode: string; aspectRatio: string }) =>
    request<Video>(`/api/videos/${id}/canvas`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(canvas),
    }),

  listTemplates: () => request<CaptionTemplate[]>('/api/templates'),

  createTemplate: (t: TemplateInput) =>
    request<CaptionTemplate>('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(t),
    }),

  updateTemplate: (id: string, t: TemplateInput) =>
    request<CaptionTemplate>(`/api/templates/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(t),
    }),

  deleteTemplate: (id: string) =>
    request<{ status: string }>(`/api/templates/${id}`, { method: 'DELETE' }),

  addEmojis: (id: string) =>
    request<{ status: string; cues: Cue[] }>(`/api/videos/${id}/emojis`, { method: 'POST' }),

  removeEmojis: (id: string) =>
    request<{ status: string; cues: Cue[] }>(`/api/videos/${id}/emojis`, { method: 'DELETE' }),
}

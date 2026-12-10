/**
 * Voice note transcription with a self-hosted Whisper server (shown as Layer 2 text on
 * /v/[shortId] and used by the automatic tone).
 *
 * Switched off until WHISPER_API_URL is set: the function then returns null without
 * contacting any service, and shares are created without a transcript.
 *
 * The server must expose the OpenAI-compatible endpoint
 *   POST {WHISPER_API_URL}/v1/audio/transcriptions   (multipart: file, model, response_format)
 * which is what open-source Whisper servers such as speaches (faster-whisper) and LocalAI
 * provide. Optional: WHISPER_API_KEY (Bearer token), WHISPER_MODEL, WHISPER_LANGUAGE.
 */

export const DEFAULT_WHISPER_MODEL = 'Systran/faster-whisper-small'

export function getWhisperConfig(): {
  url: string
  apiKey: string | null
  model: string
  language: string | null
} | null {
  const base = process.env.WHISPER_API_URL?.trim().replace(/\/+$/, '')
  if (!base) return null
  return {
    url: base.endsWith('/v1/audio/transcriptions') ? base : `${base}/v1/audio/transcriptions`,
    apiKey: process.env.WHISPER_API_KEY?.trim() || null,
    model: process.env.WHISPER_MODEL?.trim() || DEFAULT_WHISPER_MODEL,
    language: process.env.WHISPER_LANGUAGE?.trim() || null,
  }
}

export async function transcribeAudioNote(
  audioBuffer: Buffer,
  audioExt = 'webm'
): Promise<string | null> {
  const config = getWhisperConfig()
  if (!config) return null

  try {
    const form = new FormData()
    const blob = new Blob([new Uint8Array(audioBuffer)], {
      type:
        audioExt === 'm4a' ? 'audio/mp4' : audioExt === 'mp3' ? 'audio/mpeg' : `audio/${audioExt}`,
    })
    form.append('file', blob, `commentary.${audioExt}`)
    form.append('model', config.model)
    form.append('response_format', 'text')
    if (config.language) form.append('language', config.language)

    const res = await fetch(config.url, {
      method: 'POST',
      headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : undefined,
      body: form,
      signal: AbortSignal.timeout(20_000),
    })

    if (!res.ok) {
      // eslint-disable-next-line no-console
      console.warn(`[movbe] Whisper transcription failed (${res.status})`)
      return null
    }
    const text = (await res.text()).trim()
    // Some servers answer JSON even when asked for text
    if (text.startsWith('{')) {
      try {
        return ((JSON.parse(text) as { text?: string }).text || '').trim() || null
      } catch {
        return text
      }
    }
    return text || null
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[movbe] Whisper transcription error:', err)
    return null
  }
}

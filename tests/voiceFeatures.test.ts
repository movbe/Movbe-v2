import { afterEach, describe, expect, it, vi } from 'vitest'

import { parseShareToneChoice } from '@/lib/shares/quotas'
import { reshareBadge, reshareHeadline } from '@/lib/shares/reshareBadge'
import { classifyShareTone, classifyToneFromText } from '@/lib/shares/toneClassifier'
import { getWhisperConfig, transcribeAudioNote } from '@/lib/shares/transcriber'

describe('P4 automatic tone (keywords)', () => {
  it('parses the auto choice and falls back to casual', () => {
    expect(parseShareToneChoice('auto')).toBe('auto')
    expect(parseShareToneChoice('familiar')).toBe('familiar')
    expect(parseShareToneChoice('nope')).toBe('casual')
  })

  it('detects professional messages, ignoring accents and case', () => {
    expect(classifyToneFromText('Le comparto la PROPUESTA para la Reunión con el cliente')).toBe(
      'profesional'
    )
  })

  it('detects family / affectionate messages', () => {
    expect(classifyToneFromText('Mami mira esto, te quiero mucho 💛')).toBe('familiar')
  })

  it('defaults to casual without signals or on a tie', () => {
    expect(classifyToneFromText('jaja mira este gol')).toBe('casual')
    expect(classifyToneFromText('')).toBe('casual')
    expect(classifyToneFromText('mami, mira la propuesta')).toBe('casual')
  })

  it('matches whole words only', () => {
    // "tia" must not match inside "garantia"; "amor" not inside "amortizar"
    expect(classifyToneFromText('garantia para amortizar')).toBe('casual')
  })

  it('combines title, description and transcript', () => {
    expect(
      classifyShareTone({ title: 'Recorrido', description: 'para el cliente', transcript: null })
    ).toBe('profesional')
  })
})

describe('self-hosted Whisper transcription', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('is switched off (no network call) until WHISPER_API_URL is set', async () => {
    vi.stubEnv('WHISPER_API_URL', '')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    expect(getWhisperConfig()).toBeNull()
    await expect(transcribeAudioNote(Buffer.from('x'), 'webm')).resolves.toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('targets the OpenAI-compatible transcription endpoint of our server', () => {
    vi.stubEnv('WHISPER_API_URL', 'https://whisper.internal.test/')
    vi.stubEnv('WHISPER_MODEL', '')
    expect(getWhisperConfig()).toMatchObject({
      url: 'https://whisper.internal.test/v1/audio/transcriptions',
      model: 'Systran/faster-whisper-small',
      apiKey: null,
    })
  })

  it('returns the transcript text from the server', async () => {
    vi.stubEnv('WHISPER_API_URL', 'https://whisper.internal.test')
    vi.stubEnv('WHISPER_API_KEY', 'secret')
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('  hola, mira esto  ', { status: 200 }))
    await expect(transcribeAudioNote(Buffer.from('x'), 'webm')).resolves.toBe('hola, mira esto')
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('https://whisper.internal.test/v1/audio/transcriptions')
    expect((init as RequestInit).headers).toEqual({ Authorization: 'Bearer secret' })
  })

  it('returns null when the server fails', async () => {
    vi.stubEnv('WHISPER_API_URL', 'https://whisper.internal.test')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('boom', { status: 500 }))
    await expect(transcribeAudioNote(Buffer.from('x'), 'webm')).resolves.toBeNull()
  })
})

describe('P10 re-share prominence', () => {
  it('grows the badge with re-shares', () => {
    expect(reshareBadge(0)).toBeNull()
    expect(reshareBadge(1)).toBe('Re-compartido 1 vez')
    expect(reshareBadge(5)).toMatch(/^⭐ Popular/)
    expect(reshareBadge(20)).toMatch(/^🔥 Viral/)
  })

  it('only adds a preview-card headline once there is some traction', () => {
    expect(reshareHeadline(1)).toBeNull()
    expect(reshareHeadline(2)).toBe('2 personas lo re-compartieron')
    expect(reshareHeadline(25)).toMatch(/^🔥 Viral/)
  })
})

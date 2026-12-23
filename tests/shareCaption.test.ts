import { describe, expect, it } from 'vitest'

import { createI18n } from '@/lib/i18n'
import { buildShareCaption, displayUrl } from '@/lib/shares/caption'

describe('share caption', () => {
  it('shows the link the way people read it', () => {
    expect(displayUrl('https://movbe.com/p/aB3dE9')).toBe('movbe.com/p/aB3dE9')
    expect(displayUrl('http://movbe.com/p/aB3dE9/?r=x')).toBe('movbe.com/p/aB3dE9/?r=x')
  })

  it('puts the message first and the labelled link on its own line', async () => {
    const i18n = await createI18n('en')
    expect(buildShareCaption(i18n.t, 'House in El Poblado', 'https://movbe.com/p/aB3dE9')).toBe(
      'House in El Poblado\n\n▶ See the full video: movbe.com/p/aB3dE9'
    )
  })

  it('works without a message, in Spanish too', async () => {
    const i18n = await createI18n('es')
    expect(buildShareCaption(i18n.t, '  ', 'https://movbe.com/p/x')).toBe(
      '▶ Ver el video completo: movbe.com/p/x'
    )
  })
})

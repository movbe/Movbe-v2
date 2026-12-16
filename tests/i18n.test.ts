import fs from 'fs'
import path from 'path'

import { describe, expect, it } from 'vitest'

import { resolveLocale } from '@/lib/i18n/config'
import { createI18n } from '@/lib/i18n'

const LOCALES_DIR = path.join(__dirname, '..', 'lib', 'i18n', 'locales')

type Dict = { [key: string]: string | Dict }

function leafKeys(dict: Dict, prefix = ''): string[] {
  return Object.entries(dict).flatMap(([key, value]) =>
    typeof value === 'object' ? leafKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  )
}

function readArea(locale: string, file: string): Dict {
  return JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, locale, file), 'utf8'))
}

const areaFiles = fs.readdirSync(path.join(LOCALES_DIR, 'es')).filter(f => f.endsWith('.json'))

describe('translation files', () => {
  it('has the same area files for Spanish and English', () => {
    const enFiles = fs.readdirSync(path.join(LOCALES_DIR, 'en')).filter(f => f.endsWith('.json'))
    expect(enFiles.sort()).toEqual([...areaFiles].sort())
  })

  it.each(areaFiles)('%s has exactly the same keys in es and en', file => {
    expect(leafKeys(readArea('en', file)).sort()).toEqual(leafKeys(readArea('es', file)).sort())
  })

  it('never defines the same key in two area files', () => {
    const owner = new Map<string, string>()
    const clashes: string[] = []
    for (const file of areaFiles) {
      for (const key of leafKeys(readArea('es', file))) {
        if (owner.has(key)) clashes.push(`${key} (${owner.get(key)} and ${file})`)
        owner.set(key, file)
      }
    }
    expect(clashes).toEqual([])
  })

  it('has no empty translations', () => {
    for (const locale of ['es', 'en']) {
      for (const file of areaFiles) {
        const dict = readArea(locale, file)
        const empty = leafKeys(dict).filter(key => {
          const value = key.split('.').reduce<unknown>((d, k) => (d as Dict)[k], dict)
          return typeof value !== 'string' || value.trim() === ''
        })
        expect(empty, `${locale}/${file}`).toEqual([])
      }
    }
  })

  it('translates through a per-request instance', () => {
    expect(createI18n('en').t('nav.shareWithVoice')).toBe('Share with Voice')
    expect(createI18n('es').t('nav.shareWithVoice')).toBe('Compartir con Voz')
  })
})

describe('resolveLocale', () => {
  it('prefers the saved choice', () => {
    expect(resolveLocale('en', 'es-CO,es;q=0.9')).toBe('en')
    expect(resolveLocale('es', 'en-US')).toBe('es')
  })

  it('falls back to the browser language by preference order', () => {
    expect(resolveLocale(undefined, 'en-US,en;q=0.9,es;q=0.8')).toBe('en')
    expect(resolveLocale(undefined, 'fr-FR,es;q=0.5,en;q=0.4')).toBe('es')
    expect(resolveLocale('xx', 'de-DE')).toBe('es')
    expect(resolveLocale(null, null)).toBe('es')
  })
})

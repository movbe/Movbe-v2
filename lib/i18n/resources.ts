import esCommon from './locales/es/common.json'
import esLayout from './locales/es/layout.json'
import esFeed from './locales/es/feed.json'
import esShare from './locales/es/share.json'
import esAuth from './locales/es/auth.json'
import esBilling from './locales/es/billing.json'
import esAccount from './locales/es/account.json'
import esWaitlist from './locales/es/waitlist.json'
import esLegal from './locales/es/legal.json'
import esErrors from './locales/es/errors.json'
import enCommon from './locales/en/common.json'
import enLayout from './locales/en/layout.json'
import enFeed from './locales/en/feed.json'
import enShare from './locales/en/share.json'
import enAuth from './locales/en/auth.json'
import enBilling from './locales/en/billing.json'
import enAccount from './locales/en/account.json'
import enWaitlist from './locales/en/waitlist.json'
import enLegal from './locales/en/legal.json'
import enErrors from './locales/en/errors.json'

import type { Locale } from './config'

type Dict = { [key: string]: string | Dict }

/**
 * Translations are split by area (lib/i18n/locales/<lang>/<area>.json) and merged into one
 * `translation` namespace. Each area file keeps its keys under its own top-level key(s);
 * tests/i18n.test.ts checks that es and en have exactly the same keys.
 */
const AREAS: Record<Locale, Dict[]> = {
  es: Object.values({
    esCommon,
    esLayout,
    esFeed,
    esShare,
    esAuth,
    esBilling,
    esAccount,
    esWaitlist,
    esLegal,
    esErrors,
  }) as Dict[],
  en: Object.values({
    enCommon,
    enLayout,
    enFeed,
    enShare,
    enAuth,
    enBilling,
    enAccount,
    enWaitlist,
    enLegal,
    enErrors,
  }) as Dict[],
}

function merge(target: Dict, source: Dict): Dict {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key]
    if (typeof value === 'object' && typeof existing === 'object') merge(existing, value)
    else target[key] = typeof value === 'object' ? merge({}, value) : value
  }
  return target
}

export const translations: Record<Locale, Dict> = {
  es: AREAS.es.reduce((acc, part) => merge(acc, part), {} as Dict),
  en: AREAS.en.reduce((acc, part) => merge(acc, part), {} as Dict),
}

export const resources = {
  es: { translation: translations.es },
  en: { translation: translations.en },
}

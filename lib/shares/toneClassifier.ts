import { SHARE_TONES, type ShareTone } from '@/lib/shares/quotas'

/**
 * P4 automatic mode, keyword based (free, instant, no external service).
 *
 * A website can't see which chat a link is posted in, so the tone is inferred from what
 * the sharer wrote (title, description) and, when transcription is enabled, said.
 */

const PROFESSIONAL_WORDS = [
  'cliente',
  'clientes',
  'reunion',
  'propuesta',
  'cotizacion',
  'presupuesto',
  'contrato',
  'empresa',
  'equipo',
  'proyecto',
  'negocio',
  'venta',
  'ventas',
  'comercial',
  'factura',
  'precio',
  'precios',
  'inversion',
  'propiedad',
  'inmueble',
  'apartamento',
  'arriendo',
  'agendar',
  'agenda',
  'cita',
  'llamada',
  'quedo atento',
  'quedo atenta',
  'cordial',
  'estimado',
  'estimada',
  'usted',
  'le comparto',
  'le envio',
  'adjunto',
  'seguimiento',
  'oferta',
  'servicio',
  'producto',
  'demo',
  'curso',
  'clase',
  'vacante',
  'entrevista',
  'meeting',
  'client',
  'proposal',
  'quote',
  'invoice',
  'deal',
  'pricing',
  'business',
]

const FAMILY_WORDS = [
  'mama',
  'mami',
  'papa',
  'papi',
  'abuela',
  'abuelo',
  'abue',
  'tia',
  'tio',
  'prima',
  'primo',
  'hermana',
  'hermano',
  'hermanita',
  'hermanito',
  'hija',
  'hijo',
  'mi amor',
  'amor',
  'cariño',
  'carino',
  'te quiero',
  'te amo',
  'te extraño',
  'te extrano',
  'besos',
  'besito',
  'abrazo',
  'familia',
  'bebe',
  'mi vida',
  'corazon',
  'mi reina',
  'mi rey',
  '💛',
  '❤',
  '😘',
  '🥰',
  'mom',
  'dad',
  'love you',
  'miss you',
  'grandma',
  'grandpa',
  'honey',
  'sweetheart',
]

/** Lowercase and strip accents so "Reunión" matches "reunion". */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function countMatches(text: string, words: string[]): number {
  let hits = 0
  for (const word of words) {
    const w = normalize(word)
    // Whole-word match for letters; plain substring for emoji and multi-word phrases
    const pattern = /^[a-z]+$/.test(w) ? new RegExp(`(^|[^a-z])${w}($|[^a-z])`) : null
    if (pattern ? pattern.test(text) : text.includes(w)) hits++
  }
  return hits
}

/** Picks a tone from free text; 'casual' when there are no clear signals or a tie. */
export function classifyToneFromText(rawText: string): ShareTone {
  const text = normalize(rawText)
  if (!text.trim()) return 'casual'
  const professional = countMatches(text, PROFESSIONAL_WORDS)
  const family = countMatches(text, FAMILY_WORDS)
  if (professional > family) return 'profesional'
  if (family > professional) return 'familiar'
  return 'casual'
}

export function classifyShareTone(params: {
  transcript: string | null
  title: string
  description?: string
}): ShareTone {
  const text = [params.title, params.description, params.transcript].filter(Boolean).join(' \n ')
  const tone = classifyToneFromText(text)
  return SHARE_TONES.includes(tone) ? tone : 'casual'
}

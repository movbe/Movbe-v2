/**
 * Checks that payments are set up: Mercado Pago credentials, currency, webhook secret,
 * the daily reconcile job and the database tables. Read-only: it changes nothing.
 *
 *   node --env-file=.env.local scripts/mp-check.mjs
 *
 * To check what production uses:
 *   vercel env pull .env.production.local --environment=production
 *   node --env-file=.env.production.local scripts/mp-check.mjs
 */

const env = name => process.env[name]?.trim() || ''
let problems = 0
const ok = msg => console.log(`  ok    ${msg}`)
const warn = msg => console.log(`  warn  ${msg}`)
const fail = msg => {
  problems++
  console.log(`  FAIL  ${msg}`)
}

// Mercado Pago site -> the currency its accounts charge in
const SITE_CURRENCY = {
  MCO: 'COP',
  MLA: 'ARS',
  MLB: 'BRL',
  MLM: 'MXN',
  MLC: 'CLP',
  MPE: 'PEN',
  MLU: 'UYU',
}

console.log('\nMercado Pago')
const token = env('MP_ACCESS_TOKEN')
let site = null
if (!token) {
  fail('MP_ACCESS_TOKEN is empty: checkout stays off ("Payments aren\'t available yet")')
} else {
  const mode = token.startsWith('TEST-')
    ? 'TEST'
    : token.startsWith('APP_USR-')
      ? 'PRODUCTION'
      : '?'
  try {
    const res = await fetch('https://api.mercadopago.com/users/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    })
    const me = await res.json().catch(() => ({}))
    if (!res.ok) {
      fail(`MP_ACCESS_TOKEN was refused by Mercado Pago (${res.status} ${me.message ?? ''})`)
    } else {
      site = me.site_id
      ok(`token works (${mode} credentials, site ${site}, account ${me.nickname ?? me.id})`)
      if (mode === 'TEST') warn('test credentials: real cards will not be charged')
    }
  } catch (err) {
    fail(`could not reach Mercado Pago: ${err.message}`)
  }
}

const currency = (env('MP_CURRENCY') || 'COP').toUpperCase()
if (site && SITE_CURRENCY[site] && SITE_CURRENCY[site] !== currency && currency !== 'USD') {
  fail(`MP_CURRENCY=${currency} but this account (${site}) charges in ${SITE_CURRENCY[site]}`)
} else {
  ok(`charging in ${currency}`)
}
if (currency !== 'USD') {
  const rate = Number(env('USD_COP_RATE'))
  if (!Number.isFinite(rate) || rate <= 0) {
    warn('USD_COP_RATE is not set: prices use the default of 4000 per USD')
  } else {
    ok(`USD rate ${rate} (Pro = ${Math.ceil((19 * rate) / 100) * 100} ${currency}/month)`)
  }
}

if (env('MP_WEBHOOK_SECRET')) ok('MP_WEBHOOK_SECRET is set (webhooks are signature-checked)')
else
  warn(
    'MP_WEBHOOK_SECRET is empty: webhooks are accepted unsigned (still re-read from Mercado Pago)'
  )

console.log('\nSite')
const appUrl = env('NEXT_PUBLIC_APP_URL').replace(/\/+$/, '')
if (!appUrl) {
  fail('NEXT_PUBLIC_APP_URL is empty')
} else if (!appUrl.startsWith('https://')) {
  warn(
    `NEXT_PUBLIC_APP_URL is ${appUrl}: Mercado Pago needs a public https address to return and notify`
  )
} else {
  ok(`site at ${appUrl}`)
  console.log(`        webhook URL to register: ${appUrl}/api/v1/billing/webhook`)
  console.log(
    '        event: "Planes y suscripciones" (subscription_preapproval + authorized_payment)'
  )
}
if (env('CRON_SECRET')) ok('CRON_SECRET is set (daily renewal check can run)')
else fail('CRON_SECRET is empty: the daily renewal check (vercel.json cron) is refused')

console.log('\nDatabase')
const url = env('NEXT_PUBLIC_SUPABASE_URL')
const key = env('SUPABASE_SERVICE_ROLE_KEY')
if (!url || !key) {
  fail('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing')
} else {
  for (const [table, migration] of [
    ['subscriptions', '005_billing_and_teams.sql'],
    ['payments', '008_payments.sql'],
  ]) {
    const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }).catch(() => null)
    if (res?.ok) ok(`table ${table} exists`)
    else fail(`table ${table} missing: run supabase/migrations/${migration}`)
  }
}

console.log(problems ? `\n${problems} problem(s) to fix.\n` : '\nPayments are ready.\n')
process.exit(problems ? 1 : 0)

/**
 * Lets the Movbe website download files from the R2 bucket in the browser (CORS).
 *
 * The "Send video on WhatsApp" button downloads the clip straight from R2 before handing it
 * to the phone's share sheet; without this rule the browser blocks that download and the
 * site falls back to sending it through the server (only for files up to 4.4 MB).
 *
 *   node --env-file=.env.local scripts/r2-cors.mjs          show the current rule
 *   node --env-file=.env.local scripts/r2-cors.mjs --apply  set it
 *
 * Origins: NEXT_PUBLIC_APP_URL, https://movbe.com, https://www.movbe.com, plus any in
 * R2_CORS_ORIGINS (comma separated, e.g. a preview deployment or http://localhost:3000).
 */
import { GetBucketCorsCommand, PutBucketCorsCommand, S3Client } from '@aws-sdk/client-s3'

const env = name => process.env[name]?.trim() || ''
for (const name of [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
]) {
  if (!env(name)) {
    console.error(`Missing ${name}. Run with: node --env-file=.env.local scripts/r2-cors.mjs`)
    process.exit(1)
  }
}

// Same endpoint rules as lib/storage/r2.ts (jurisdiction buckets, pasted S3 API URLs)
const raw = env('R2_ACCOUNT_ID')
const fromUrl = raw.match(
  /^(?:https?:\/\/)?([0-9a-f]{32})(?:\.([a-z]+))?\.r2\.cloudflarestorage\.com/i
)
const accountId = fromUrl ? fromUrl[1] : raw
const jurisdiction = (env('R2_JURISDICTION') || fromUrl?.[2] || '').toLowerCase()
const endpoint = `https://${accountId}.${jurisdiction ? `${jurisdiction}.` : ''}r2.cloudflarestorage.com`

const client = new S3Client({
  region: 'auto',
  endpoint,
  credentials: {
    accessKeyId: env('R2_ACCESS_KEY_ID'),
    secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
  },
})
const Bucket = env('R2_BUCKET_NAME')

const origins = [
  ...new Set(
    [
      env('NEXT_PUBLIC_APP_URL'),
      'https://movbe.com',
      'https://www.movbe.com',
      ...env('R2_CORS_ORIGINS').split(','),
    ]
      .map(o => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  ),
]

if (process.argv.includes('--apply')) {
  await client.send(
    new PutBucketCorsCommand({
      Bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: origins,
            AllowedMethods: ['GET', 'HEAD'],
            AllowedHeaders: ['*'],
            ExposeHeaders: ['Content-Length', 'Content-Type'],
            MaxAgeSeconds: 86400,
          },
        ],
      },
    })
  )
  console.log(`CORS set on ${Bucket} for:\n  ${origins.join('\n  ')}`)
} else {
  try {
    const current = await client.send(new GetBucketCorsCommand({ Bucket }))
    console.log(JSON.stringify(current.CORSRules, null, 2))
  } catch (err) {
    console.log(err.name === 'NoSuchCORSConfiguration' ? 'No CORS rule on the bucket yet.' : err)
  }
  console.log(`\nWould allow:\n  ${origins.join('\n  ')}\nRun again with --apply to set it.`)
}

import path from 'path'
import { fileURLToPath } from 'url'

import { defineConfig } from 'vitest/config'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '@': root },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Never pick up real credentials from the developer's shell during unit tests
    env: {
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      R2_ACCOUNT_ID: '',
      OPENAI_API_KEY: '',
    },
  },
})

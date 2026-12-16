import type { Metadata } from 'next'

import { getServerT } from '@/lib/i18n/server'

export function generateMetadata(): Metadata {
  const t = getServerT()
  return {
    title: t('authPages.meta.title'),
    description: t('authPages.meta.description'),
  }
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children
}

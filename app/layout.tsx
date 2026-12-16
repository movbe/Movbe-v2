import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'

import { ClientLayout } from '@/components/ClientLayout'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import { I18nProvider } from '@/components/I18nProvider'
import { StoreProvider } from '@/components/StoreProvider'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/toaster'
import { SidebarProvider } from '@/contexts/SidebarContext'
import { getRequestLocale, getServerT } from '@/lib/i18n/server'

import 'slick-carousel/slick/slick-theme.css'
import 'slick-carousel/slick/slick.css'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export async function generateMetadata(): Promise<Metadata> {
  const locale = getRequestLocale()
  const t = getServerT(locale)
  const title = t('meta.title')
  const description = t('meta.description')
  return {
    metadataBase: new URL('https://movbe.com'),
    title,
    description,
    keywords: [
      'videos',
      'streaming',
      'creadores',
      'contenido',
      'entertainment',
      'MOVBE',
      'plataforma',
      'monetización',
    ],
    authors: [{ name: 'MOVBE Team' }],
    creator: 'MOVBE',
    publisher: 'MOVBE',
    generator: 'Next.js',
    applicationName: 'MOVBE',
    referrer: 'origin-when-cross-origin',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      type: 'website',
      locale: locale === 'en' ? 'en_US' : 'es_CO',
      alternateLocale: locale === 'en' ? ['es_CO'] : ['en_US'],
      url: 'https://movbe.com',
      siteName: 'MOVBE',
      title,
      description,
      images: [
        {
          url: '/og-image.jpg',
          width: 1200,
          height: 630,
          alt: t('meta.ogAlt'),
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      site: '@MOVBE',
      creator: '@MOVBE',
      title,
      description,
      images: ['/og-image.jpg'],
    },
    icons: {
      icon: [{ url: '/favicon.ico' }],
      //   { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      //   { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      // ],
      // apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
      // other: [
      //   {
      //     rel: 'mask-icon',
      //     url: '/safari-pinned-tab.svg',
      //     color: '#1a1a1a',
      //   },
    },
    manifest: '/site.webmanifest',
    category: 'entertainment',
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#1a1a1a' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = getRequestLocale()
  return (
    // translate='no': the site has its own Spanish and English. Browser machine translation
    // rewrites React's text nodes, and page changes then crash with removeChild/insertBefore errors.
    <html lang={locale} translate='no' suppressHydrationWarning>
      <head>
        <meta name='google' content='notranslate' />
        <GoogleAnalytics />
      </head>
      <body className={`${inter.className} antialiased overflow-x-hidden overflow-y-auto`}>
        <ThemeProvider
          attribute='class'
          defaultTheme='light'
          enableSystem
          disableTransitionOnChange
        >
          <StoreProvider>
            <I18nProvider locale={locale}>
              <SidebarProvider>
                <ClientLayout>{children}</ClientLayout>
                <Toaster />
              </SidebarProvider>
            </I18nProvider>
          </StoreProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

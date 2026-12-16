'use client'

import { ArrowLeft, Shield } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const CONTACT_EMAIL = 'movbe58@gmail.com'

export default function PrivacyPage() {
  const router = useRouter()
  const { t, i18n } = useTranslation()
  const dateLocale = i18n.language === 'en' ? 'en-US' : 'es-CO'

  return (
    <div className='min-h-screen bg-muted/50 p-4 relative overflow-y-auto mobile-scroll-container ios-scroll-fix'>
      {/* Logo - top left */}
      <Link href='/' className='absolute top-4 left-4 z-10'>
        <Image
          src='/logo_black.png'
          alt='Movbe'
          width={96}
          height={32}
          className='dark:hidden w-24 h-auto'
        />
        <Image
          src='/logo_white.png'
          alt='Movbe'
          width={100}
          height={32}
          className='hidden dark:block w-24 h-auto'
        />
      </Link>

      <div className='max-w-4xl mx-auto'>
        <Card className='relative mt-16'>
          {/* Back arrow - top left of card */}
          <Button
            variant='ghost'
            size='icon'
            className='absolute top-4 left-4 z-10'
            onClick={() => router.back()}
            aria-label={t('legal.common.back')}
          >
            <ArrowLeft className='h-6 w-6' />
          </Button>

          <CardHeader className='pt-16 text-center'>
            <div className='flex flex-col sm:flex-row items-center justify-center gap-2 mb-2'>
              <Shield className='h-6 w-6 shrink-0 text-primary' />
              <CardTitle className='text-2xl sm:text-3xl break-words'>
                {t('legal.privacy.title')}
              </CardTitle>
            </div>
            <p className='text-muted-foreground'>
              Movbe &bull; Rompehielo &bull;{' '}
              {t('legal.common.lastUpdated', {
                date: new Date().toLocaleDateString(dateLocale),
              })}
            </p>
          </CardHeader>

          <CardContent className='space-y-6 text-sm sm:text-base break-words'>
            <section className='p-4 rounded-lg bg-primary/5 border border-primary/20'>
              <p className='leading-relaxed'>
                <span className='font-semibold text-foreground'>
                  {t('legal.common.controller')}
                </span>{' '}
                Movbe
                <br />
                <span className='font-semibold text-foreground'>
                  {t('legal.common.contactEmail')}
                </span>{' '}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className='text-primary hover:underline font-medium break-all'
                >
                  {CONTACT_EMAIL}
                </a>
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.collect.title')}</h2>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.privacy.collect.body')}
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.use.title')}</h2>
              <div className='text-muted-foreground leading-relaxed space-y-2'>
                <p>{t('legal.privacy.use.intro')}</p>
                <ul className='list-disc list-inside space-y-1.5 ml-4'>
                  <li>{t('legal.privacy.use.items.i1')}</li>
                  <li>{t('legal.privacy.use.items.i2')}</li>
                  <li>{t('legal.privacy.use.items.i3')}</li>
                  <li>{t('legal.privacy.use.items.i4')}</li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.protect.title')}</h2>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.privacy.protect.body')}
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.sharing.title')}</h2>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.privacy.sharing.body')}
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.retention.title')}</h2>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.privacy.retention.body')}
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.privacy.rights.title')}</h2>
              <p className='text-muted-foreground leading-relaxed mb-3'>
                {t('legal.privacy.rights.body')}
              </p>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.privacy.rights.request')}{' '}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className='text-primary hover:underline font-medium break-all'
                >
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>

            <section className='pt-4 border-t'>
              <h2 className='text-lg font-semibold mb-3'>{t('legal.privacy.consent.title')}</h2>
              <div className='space-y-4 text-muted-foreground'>
                <div className='p-3 bg-muted/40 rounded-lg border'>
                  <p className='font-medium text-foreground text-sm'>
                    {t('legal.privacy.consent.noticeLabel')}
                  </p>
                  <p className='text-xs sm:text-sm italic mt-1'>
                    &ldquo;{t('legal.privacy.consent.noticeQuote')}&rdquo;
                  </p>
                </div>
                <div className='p-3 bg-muted/40 rounded-lg border'>
                  <p className='font-medium text-foreground text-sm'>
                    {t('legal.privacy.consent.marketingLabel')}
                  </p>
                  <p className='text-xs sm:text-sm italic mt-1'>
                    &ldquo;{t('legal.privacy.consent.marketingQuote')}&rdquo;
                  </p>
                </div>
              </div>
            </section>

            <div className='pt-6 border-t flex flex-col sm:flex-row justify-between items-center text-center text-xs text-muted-foreground gap-2'>
              <p>{t('legal.common.copyright', { year: new Date().getFullYear() })}</p>
              <Link href='/waitlist' className='text-primary hover:underline'>
                {t('legal.privacy.waitlistLink')} &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

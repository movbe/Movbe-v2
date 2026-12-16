'use client'

import { ArrowLeft } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const PRIVACY_EMAIL = 'movbe58@gmail.com'

export default function TermsPage() {
  const router = useRouter()
  const { t, i18n } = useTranslation()
  const dateLocale = i18n.language === 'en' ? 'en-US' : 'es-CO'

  const listSection = (n: 's3' | 's4' | 's5', items: string[]) => (
    <section>
      <h2 className='text-xl font-semibold mb-3'>{t(`legal.terms.${n}.title`)}</h2>
      <div className='text-muted-foreground leading-relaxed space-y-2'>
        <p>{t(`legal.terms.${n}.intro`)}</p>
        <ul className='list-disc list-inside space-y-1 ml-4'>
          {items.map(item => (
            <li key={item}>{t(`legal.terms.${n}.items.${item}`)}</li>
          ))}
        </ul>
      </div>
    </section>
  )

  const textSection = (n: 's1' | 's2' | 's6' | 's7' | 's8' | 's9') => (
    <section>
      <h2 className='text-xl font-semibold mb-3'>{t(`legal.terms.${n}.title`)}</h2>
      <p className='text-muted-foreground leading-relaxed'>{t(`legal.terms.${n}.p1`)}</p>
    </section>
  )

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
            <CardTitle className='text-2xl sm:text-3xl break-words'>
              {t('legal.terms.title')}
            </CardTitle>
            <p className='text-muted-foreground'>
              {t('legal.common.lastUpdated', {
                date: new Date().toLocaleDateString(dateLocale),
              })}
            </p>
          </CardHeader>

          <CardContent className='space-y-6 text-sm sm:text-base break-words'>
            {textSection('s1')}
            {textSection('s2')}
            {listSection('s3', ['i1', 'i2', 'i3', 'i4'])}
            {listSection('s4', ['i1', 'i2', 'i3', 'i4'])}
            {listSection('s5', ['i1', 'i2', 'i3', 'i4', 'i5'])}
            {textSection('s6')}
            {textSection('s7')}
            {textSection('s8')}
            {textSection('s9')}

            <section>
              <h2 className='text-xl font-semibold mb-3'>{t('legal.terms.s10.title')}</h2>
              <p className='text-muted-foreground leading-relaxed'>
                {t('legal.terms.s10.p1')}
                <br />
                <span className='font-medium'>{t('legal.terms.s10.email')}</span>{' '}
                <span className='break-all'>legal@movbe.com</span>
                <br />
                <span className='font-medium'>{t('legal.terms.s10.phone')}</span>{' '}
                <a href='tel:+573102268850' className='hover:underline'>
                  +57 310 226 8850
                </a>
              </p>
            </section>

            <section>
              <h2 className='text-xl font-semibold mb-3'>
                {t('legal.terms.privacySection.title')}
              </h2>
              <div className='text-muted-foreground leading-relaxed space-y-4'>
                <p>
                  <span className='font-semibold text-foreground'>
                    {t('legal.common.controller')}
                  </span>{' '}
                  Movbe
                  <br />
                  <span className='font-semibold text-foreground'>
                    {t('legal.common.contactEmail')}
                  </span>{' '}
                  <a
                    href={`mailto:${PRIVACY_EMAIL}`}
                    className='text-primary hover:underline break-all'
                  >
                    {PRIVACY_EMAIL}
                  </a>
                </p>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.collect.title')}
                  </h3>
                  <p>{t('legal.privacy.collect.body')}</p>
                </div>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.use.title')}
                  </h3>
                  <p className='mb-2'>{t('legal.privacy.use.intro')}</p>
                  <ul className='list-disc list-inside space-y-1 ml-4'>
                    <li>{t('legal.privacy.use.items.i1')}</li>
                    <li>{t('legal.privacy.use.items.i2')}</li>
                    <li>{t('legal.privacy.use.items.i3')}</li>
                    <li>{t('legal.privacy.use.items.i4')}</li>
                  </ul>
                </div>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.protect.title')}
                  </h3>
                  <p>{t('legal.privacy.protect.body')}</p>
                </div>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.sharing.title')}
                  </h3>
                  <p>{t('legal.privacy.sharing.body')}</p>
                </div>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.retention.title')}
                  </h3>
                  <p>{t('legal.privacy.retention.body')}</p>
                </div>

                <div>
                  <h3 className='font-semibold text-foreground mb-1'>
                    {t('legal.privacy.rights.title')}
                  </h3>
                  <p>{t('legal.privacy.rights.body')}</p>
                  <p className='mt-1'>
                    {t('legal.privacy.rights.request')}{' '}
                    <a
                      href={`mailto:${PRIVACY_EMAIL}`}
                      className='text-primary hover:underline break-all'
                    >
                      {PRIVACY_EMAIL}
                    </a>
                    .
                  </p>
                </div>

                <div className='bg-muted/40 p-4 rounded-lg space-y-3 border'>
                  <h4 className='font-semibold text-foreground text-sm'>
                    {t('legal.terms.privacySection.consentTitle')}
                  </h4>
                  <div className='space-y-2 text-xs sm:text-sm'>
                    <div>
                      <span className='font-medium text-foreground'>
                        {t('legal.terms.privacySection.noticeLabel')}
                      </span>{' '}
                      <span className='text-muted-foreground'>
                        {t('legal.terms.privacySection.noticeRequired')}
                      </span>
                      <p className='italic mt-0.5 text-muted-foreground'>
                        &ldquo;{t('legal.privacy.consent.noticeQuote')}&rdquo;
                      </p>
                    </div>
                    <div>
                      <span className='font-medium text-foreground'>
                        {t('legal.terms.privacySection.marketingLabel')}
                      </span>{' '}
                      <span className='text-muted-foreground'>
                        {t('legal.terms.privacySection.marketingOptional')}
                      </span>
                      <p className='italic mt-0.5 text-muted-foreground'>
                        &ldquo;{t('legal.privacy.consent.marketingQuote')}&rdquo;
                      </p>
                    </div>
                    <div className='pt-1'>
                      <span className='font-medium text-foreground'>
                        {t('legal.terms.privacySection.privacyContact')}
                      </span>{' '}
                      <a
                        href={`mailto:${PRIVACY_EMAIL}`}
                        className='text-primary hover:underline break-all'
                      >
                        {PRIVACY_EMAIL}
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className='pt-6 border-t'>
              <p className='text-center text-xs text-muted-foreground'>
                {t('legal.common.copyright', { year: 2024 })}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

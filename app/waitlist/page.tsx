'use client'

import { Sparkles, Users, Rocket, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import HeaderDynamic from '@/components/HeaderDynamic'
import { PageTransition } from '@/components/PageTransition'
import Sidebar from '@/components/Sidebar'
import WaitlistForm from '@/components/WaitlistForm'
import { Suspense } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

export default function WaitlistPage() {
  const dispatch = useAppDispatch()
  const { t } = useTranslation()
  const strong = <strong className='text-foreground' />

  return (
    <PageTransition>
      <div className='flex flex-col min-h-screen'>
        <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
        <div className='flex flex-1 pt-16 sm:pt-20'>
          <Sidebar />
          <div className='flex-1 bg-gradient-to-br from-background via-background to-muted/20 p-3 sm:p-4 md:p-6 lg:p-8 overflow-y-auto'>
            <div className='w-full max-w-6xl mx-auto py-4 space-y-8'>
              {/* Header Hero */}
              <div className='text-center space-y-3 sm:space-y-4 max-w-3xl mx-auto'>
                <div className='inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs sm:text-sm font-medium border border-primary/20'>
                  <Sparkles className='h-3.5 w-3.5' /> {t('waitlist.page.badge')}
                </div>
                <h1 className='text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight bg-gradient-to-r from-primary via-primary/80 to-foreground bg-clip-text text-transparent'>
                  {t('waitlist.page.title')}
                </h1>
                <p className='text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed'>
                  {t('waitlist.page.intro')}
                </p>
                <div className='pt-1'>
                  <Link
                    href='/'
                    className='inline-flex items-center text-xs sm:text-sm text-primary hover:underline font-medium'
                  >
                    {t('waitlist.page.exploreLink')}
                  </Link>
                </div>
              </div>

              {/* Grid with Form and Info Cards */}
              <div className='grid grid-cols-1 lg:grid-cols-12 gap-8 items-start'>
                {/* Formulario Principal (col-span-8) */}
                <div className='lg:col-span-8 order-1'>
                  <Suspense
                    fallback={
                      <div className='p-12 text-center text-muted-foreground'>
                        <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4' />
                        {t('waitlist.page.loadingForm')}
                      </div>
                    }
                  >
                    <WaitlistForm />
                  </Suspense>
                </div>

                {/* Columna Lateral con Ventajas y Confianza (col-span-4) */}
                <div className='lg:col-span-4 order-2 space-y-4 sm:space-y-6'>
                  {/* Beneficios */}
                  <Card className='border shadow-md bg-card/60 backdrop-blur-sm'>
                    <CardHeader className='pb-3'>
                      <CardTitle className='text-base sm:text-lg flex items-center gap-2'>
                        <Rocket className='h-5 w-5 text-primary' />
                        {t('waitlist.page.benefitsTitle')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className='space-y-3 text-xs sm:text-sm text-muted-foreground'>
                      <div className='flex gap-2.5 items-start'>
                        <span className='font-bold text-primary'>01.</span>
                        <p>
                          <Trans i18nKey='waitlist.page.benefit1' components={{ strong }} />
                        </p>
                      </div>
                      <div className='flex gap-2.5 items-start'>
                        <span className='font-bold text-primary'>02.</span>
                        <p>
                          <Trans i18nKey='waitlist.page.benefit2' components={{ strong }} />
                        </p>
                      </div>
                      <div className='flex gap-2.5 items-start'>
                        <span className='font-bold text-primary'>03.</span>
                        <p>
                          <Trans i18nKey='waitlist.page.benefit3' components={{ strong }} />
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Compromiso de Privacidad */}
                  <Card className='border shadow-md bg-gradient-to-br from-primary/5 via-primary/10 to-transparent'>
                    <CardHeader className='pb-3'>
                      <CardTitle className='text-base sm:text-lg flex items-center gap-2'>
                        <ShieldCheck className='h-5 w-5 text-primary' />
                        {t('waitlist.page.privacyTitle')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className='space-y-2.5 text-xs sm:text-sm text-muted-foreground'>
                      <p>{t('waitlist.page.privacyBody')}</p>
                      <p className='text-xs pt-1'>
                        {t('waitlist.page.privacyQuestions')}{' '}
                        <a
                          href='mailto:movbe58@gmail.com'
                          className='text-primary hover:underline font-medium'
                        >
                          movbe58@gmail.com
                        </a>
                      </p>
                    </CardContent>
                  </Card>

                  {/* Comunidad */}
                  <Card className='border shadow-md bg-card/60 backdrop-blur-sm'>
                    <CardContent className='pt-6 space-y-2 text-center text-xs sm:text-sm text-muted-foreground'>
                      <div className='w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2'>
                        <Users className='h-5 w-5' />
                      </div>
                      <h4 className='font-semibold text-foreground text-sm'>
                        {t('waitlist.page.communityTitle')}
                      </h4>
                      <p>{t('waitlist.page.communityBody')}</p>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}

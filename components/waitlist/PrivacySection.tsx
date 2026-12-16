'use client'

import { ChevronDown, ChevronUp, Shield } from 'lucide-react'
import Link from 'next/link'
import React, { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

const PRIVACY_EMAIL = 'movbe58@gmail.com'

interface PrivacySectionProps {
  privacyAccepted: boolean
  onPrivacyChange: (accepted: boolean) => void
  promotionalConsent: boolean
  onPromotionalChange: (consent: boolean) => void
  privacyError: boolean
  disabled?: boolean
}

export function PrivacySection({
  privacyAccepted,
  onPrivacyChange,
  promotionalConsent,
  onPromotionalChange,
  privacyError,
  disabled = false,
}: PrivacySectionProps) {
  const [showFullPrivacy, setShowFullPrivacy] = useState(false)
  const { t } = useTranslation()
  const mail = <a href={`mailto:${PRIVACY_EMAIL}`} className='text-primary hover:underline' />

  return (
    <div className='rounded-xl border bg-muted/20 p-4 sm:p-5 space-y-4'>
      <div className='flex items-start justify-between gap-3'>
        <div className='flex min-w-0 items-center gap-2'>
          <Shield className='h-5 w-5 text-primary shrink-0' />
          <div className='min-w-0'>
            <h3 className='font-semibold text-sm sm:text-base text-foreground'>
              {t('waitlist.privacy.title')}
            </h3>
            <p className='text-xs text-muted-foreground'>
              {t('waitlist.privacy.controller')}{' '}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className='text-primary hover:underline font-medium'
              >
                movbe58@gmail.com
              </a>
            </p>
          </div>
        </div>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => setShowFullPrivacy(!showFullPrivacy)}
          className='h-8 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0'
        >
          {showFullPrivacy ? (
            <>
              <ChevronUp className='h-4 w-4 mr-1' /> {t('waitlist.privacy.hideDetails')}
            </>
          ) : (
            <>
              <ChevronDown className='h-4 w-4 mr-1' /> {t('waitlist.privacy.showDetails')}
            </>
          )}
        </Button>
      </div>

      {/* Texto íntegro del aviso */}
      {showFullPrivacy && (
        <div className='text-xs leading-relaxed text-muted-foreground space-y-3.5 pt-2 border-t max-h-72 overflow-y-auto pr-2 rounded'>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.collectTitle')}
            </strong>
            <p>{t('waitlist.privacy.collectBody')}</p>
          </div>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.useTitle')}
            </strong>
            <p className='mb-1'>{t('waitlist.privacy.useIntro')}</p>
            <ul className='list-disc list-inside space-y-0.5 ml-2'>
              <li>{t('waitlist.privacy.use1')}</li>
              <li>{t('waitlist.privacy.use2')}</li>
              <li>{t('waitlist.privacy.use3')}</li>
              <li>{t('waitlist.privacy.use4')}</li>
            </ul>
          </div>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.protectTitle')}
            </strong>
            <p>{t('waitlist.privacy.protectBody')}</p>
          </div>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.shareTitle')}
            </strong>
            <p>{t('waitlist.privacy.shareBody')}</p>
          </div>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.retentionTitle')}
            </strong>
            <p>{t('waitlist.privacy.retentionBody')}</p>
          </div>
          <div>
            <strong className='text-foreground block mb-0.5'>
              {t('waitlist.privacy.rightsTitle')}
            </strong>
            <p>{t('waitlist.privacy.rightsBody')}</p>
            <p className='mt-1'>
              <Trans
                i18nKey='waitlist.privacy.rightsRequest'
                values={{ email: PRIVACY_EMAIL }}
                components={{ mail }}
              />
            </p>
          </div>
        </div>
      )}

      {/* Checkboxes de consentimiento */}
      <div className='space-y-4 pt-2 border-t'>
        {/* Checkbox Obligatorio */}
        <div
          className={`p-3 rounded-lg border transition-colors ${
            privacyError
              ? 'border-destructive bg-destructive/5'
              : 'border-border/60 bg-background/50 hover:bg-background'
          }`}
        >
          <div className='flex items-start space-x-3'>
            <Checkbox
              id='privacy-accept-check'
              checked={privacyAccepted}
              onCheckedChange={checked => onPrivacyChange(Boolean(checked))}
              disabled={disabled}
              className='mt-1'
            />
            <div className='space-y-1'>
              <Label
                htmlFor='privacy-accept-check'
                className='text-xs sm:text-sm font-medium leading-relaxed cursor-pointer text-foreground'
              >
                <span className='font-bold text-destructive mr-1'>*</span>
                <strong className='underline-offset-2'>
                  {t('waitlist.privacy.acceptTitle')}
                </strong>{' '}
                <span className='text-xs font-normal text-muted-foreground'>
                  {t('waitlist.privacy.acceptHint')}
                </span>
              </Label>
              <p className='text-xs text-muted-foreground leading-relaxed'>
                {t('waitlist.privacy.acceptBody')}
              </p>
            </div>
          </div>
          {privacyError && (
            <p className='text-xs font-medium text-destructive mt-2 ml-7'>
              {t('waitlist.privacy.acceptError')}
            </p>
          )}
        </div>

        {/* Checkbox Opcional */}
        <div className='p-3 rounded-lg border border-border/60 bg-background/50 hover:bg-background transition-colors'>
          <div className='flex items-start space-x-3'>
            <Checkbox
              id='promotional-consent-check'
              checked={promotionalConsent}
              onCheckedChange={checked => onPromotionalChange(Boolean(checked))}
              disabled={disabled}
              className='mt-1'
            />
            <div className='space-y-1'>
              <Label
                htmlFor='promotional-consent-check'
                className='text-xs sm:text-sm font-medium leading-relaxed cursor-pointer text-foreground'
              >
                <strong>{t('waitlist.privacy.promoTitle')}</strong>{' '}
                <span className='text-xs font-normal text-muted-foreground'>
                  {t('waitlist.privacy.promoHint')}
                </span>
              </Label>
              <p className='text-xs text-muted-foreground leading-relaxed'>
                <Trans
                  i18nKey='waitlist.privacy.promoBody'
                  values={{ email: PRIVACY_EMAIL }}
                  components={{ mail }}
                />
              </p>
            </div>
          </div>
        </div>

        {/* Contacto adicional para consultas sobre privacidad */}
        <div className='text-xs text-muted-foreground pt-1 flex items-center justify-between flex-wrap gap-2'>
          <span>
            {t('waitlist.privacy.contact')}{' '}
            <a
              href={`mailto:${PRIVACY_EMAIL}`}
              className='text-primary font-medium hover:underline'
            >
              movbe58@gmail.com
            </a>
          </span>
          <Link
            href='/privacy'
            target='_blank'
            className='text-primary font-medium hover:underline'
          >
            {t('waitlist.privacy.fullNotice')}
          </Link>
        </div>
      </div>
    </div>
  )
}

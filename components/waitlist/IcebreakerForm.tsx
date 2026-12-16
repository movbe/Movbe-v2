'use client'

import { Mail, Send, Sparkles, User } from 'lucide-react'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useToast } from '@/lib/hooks/use-toast'
import { waitlistService } from '@/lib/services/WaitlistService'
import { PrivacySection } from './PrivacySection'

interface IcebreakerFormProps {
  onSuccess: (data: { name: string; email: string }) => void
}

const BASE = 'waitlist.icebreaker'

// Radio values are option keys; answers are saved in Spanish whatever the UI language
const Q2 = ['creator', 'entrepreneur', 'company', 'agency']
const Q3 = ['physical', 'service', 'both', 'contentOnly']
const Q4 = ['whatsapp', 'instagram', 'tiktok', 'youtube']
const Q5 = ['upTo5', 'upTo15', 'upTo30', 'over30']
const Q6 = ['low', 'mid', 'high']
const Q7 = ['uglyLink', 'loseBrand', 'download', 'distrust']
const Q8 = ['yes', 'no', 'maybe']
const Q9 = ['yes', 'infoOnly']

const OPTION_ROW =
  'flex items-center space-x-2.5 p-2.5 rounded-lg hover:bg-muted/50 border border-transparent hover:border-border transition-colors'
const OPTION_LABEL = 'text-xs sm:text-sm cursor-pointer flex-1 font-normal'

export function IcebreakerForm({ onSuccess }: IcebreakerFormProps) {
  const { toast } = useToast()
  const { t, i18n } = useTranslation()
  const tEs = i18n.getFixedT('es')

  // Q1
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')

  // Q2
  const [roleDefinition, setRoleDefinition] = useState('')

  // Q3
  const [productType, setProductType] = useState('')

  // Q4
  const [mainNetwork, setMainNetwork] = useState('')
  const [mainNetworkOther, setMainNetworkOther] = useState('')

  // Q5
  const [videosPerMonth, setVideosPerMonth] = useState('')

  // Q6
  const [adSpendMonthly, setAdSpendMonthly] = useState('')

  // Q7
  const [sharingFrustration, setSharingFrustration] = useState('')
  const [sharingFrustrationOther, setSharingFrustrationOther] = useState('')

  // Q8
  const [icebreakerBoostBelief, setIcebreakerBoostBelief] = useState('')
  const [icebreakerWhy, setIcebreakerWhy] = useState('')

  // Q9
  const [betaContactConsent, setBetaContactConsent] = useState('')

  // Privacy Policy
  const [privacyAccepted, setPrivacyAccepted] = useState(false)
  const [promotionalConsent, setPromotionalConsent] = useState(false)
  const [privacyError, setPrivacyError] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  /** Spanish text of the chosen option, as stored before the site was bilingual. */
  const answer = (question: string, value: string) =>
    value ? tEs(`${BASE}.${question}Options.${value}`) : ''

  const renderOptions = (question: string, keys: string[], idPrefix: string) =>
    keys.map(key => (
      <div key={key} className={OPTION_ROW}>
        <RadioGroupItem value={key} id={`${idPrefix}-${key}`} />
        <Label htmlFor={`${idPrefix}-${key}`} className={OPTION_LABEL}>
          {t(`${BASE}.${question}Options.${key}`)}
        </Label>
      </div>
    ))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!name.trim() || !email.trim()) {
      toast({
        title: t('waitlist.fields.requiredTitle'),
        description: t(`${BASE}.requiredFields`),
        variant: 'destructive',
      })
      return
    }

    if (!privacyAccepted) {
      setPrivacyError(true)
      toast({
        title: t('waitlist.fields.privacyRequiredTitle'),
        description: t('waitlist.fields.privacyRequired'),
        variant: 'destructive',
      })
      return
    }

    setIsSubmitting(true)
    setPrivacyError(false)

    try {
      await waitlistService.submitWaitlist({
        waitlistType: 'icebreaker',
        name,
        email,
        privacyAccepted,
        promotionalConsent,
        responses: {
          roleDefinition: answer('q2', roleDefinition),
          productType: answer('q3', productType),
          mainNetwork:
            mainNetwork === 'otro' ? `Otro: ${mainNetworkOther}` : answer('q4', mainNetwork),
          videosPerMonth: answer('q5', videosPerMonth),
          adSpendMonthly: answer('q6', adSpendMonthly),
          sharingFrustration:
            sharingFrustration === 'otro'
              ? `Otro: ${sharingFrustrationOther}`
              : answer('q7', sharingFrustration),
          icebreakerBoostBelief: answer('q8', icebreakerBoostBelief),
          icebreakerWhy,
          betaContactConsent: answer('q9', betaContactConsent),
        },
      })

      toast({
        title: t(`${BASE}.successTitle`),
        description: t(`${BASE}.successBody`),
      })
      onSuccess({ name, email })
    } catch {
      toast({
        title: t('waitlist.fields.savedTitle'),
        description: t(`${BASE}.savedBody`),
      })
      onSuccess({ name, email })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-8'>
      {/* Encabezado del Formulario */}
      <div className='p-4 rounded-xl bg-gradient-to-r from-blue-500/10 via-primary/10 to-transparent border border-blue-500/20 space-y-2'>
        <div className='flex items-center gap-2 text-blue-500 font-bold text-xs uppercase tracking-wider'>
          <Sparkles className='h-4 w-4 shrink-0' />
          <span>{t(`${BASE}.eyebrow`)}</span>
        </div>
        <h3 className='text-lg sm:text-xl font-bold text-foreground'>{t(`${BASE}.title`)}</h3>
        <p className='text-xs sm:text-sm text-muted-foreground leading-relaxed'>
          {t(`${BASE}.intro`)}
        </p>
      </div>

      {/* Pregunta 1 */}
      <div className='space-y-4 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q1`)}</Label>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
          <div className='space-y-2'>
            <Label
              htmlFor='ice-q1-name'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <User className='h-3.5 w-3.5 text-primary' /> {t('waitlist.fields.nameRequired')}
            </Label>
            <Input
              id='ice-q1-name'
              type='text'
              placeholder={t(`${BASE}.namePlaceholder`)}
              value={name}
              onChange={e => setName(e.target.value)}
              required
              disabled={isSubmitting}
              className='h-10'
            />
          </div>

          <div className='space-y-2'>
            <Label
              htmlFor='ice-q1-email'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <Mail className='h-3.5 w-3.5 text-primary' /> {t('waitlist.fields.emailRequired')}
            </Label>
            <Input
              id='ice-q1-email'
              type='email'
              placeholder={t('waitlist.fields.emailPlaceholder')}
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              disabled={isSubmitting}
              className='h-10'
            />
          </div>
        </div>
      </div>

      {/* Pregunta 2 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q2`)}</Label>
        <RadioGroup
          value={roleDefinition}
          onValueChange={setRoleDefinition}
          className='space-y-2 pt-1'
        >
          {renderOptions('q2', Q2, 'role')}
        </RadioGroup>
      </div>

      {/* Pregunta 3 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q3`)}</Label>
        <RadioGroup value={productType} onValueChange={setProductType} className='space-y-2 pt-1'>
          {renderOptions('q3', Q3, 'prod')}
        </RadioGroup>
      </div>

      {/* Pregunta 4 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q4`)}</Label>
        <RadioGroup value={mainNetwork} onValueChange={setMainNetwork} className='space-y-2 pt-1'>
          {renderOptions('q4', Q4, 'net')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otro' id='net-otro' />
            <Label
              htmlFor='net-otro'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.other')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q4OtherPlaceholder`)}
              value={mainNetworkOther}
              onChange={e => {
                setMainNetworkOther(e.target.value)
                setMainNetwork('otro')
              }}
              className='h-8 text-xs flex-1 min-w-0'
            />
          </div>
        </RadioGroup>
      </div>

      {/* Pregunta 5 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q5`)}</Label>
        <RadioGroup
          value={videosPerMonth}
          onValueChange={setVideosPerMonth}
          className='space-y-2 pt-1'
        >
          {renderOptions('q5', Q5, 'vids')}
        </RadioGroup>
      </div>

      {/* Pregunta 6 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q6`)}</Label>
        <RadioGroup
          value={adSpendMonthly}
          onValueChange={setAdSpendMonthly}
          className='space-y-2 pt-1'
        >
          {renderOptions('q6', Q6, 'spend')}
        </RadioGroup>
      </div>

      {/* Pregunta 7 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q7`)}</Label>
        <RadioGroup
          value={sharingFrustration}
          onValueChange={setSharingFrustration}
          className='space-y-2 pt-1'
        >
          {renderOptions('q7', Q7, 'frust-share')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otro' id='frust-share-otro' />
            <Label
              htmlFor='frust-share-otro'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.other')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q7OtherPlaceholder`)}
              value={sharingFrustrationOther}
              onChange={e => {
                setSharingFrustrationOther(e.target.value)
                setSharingFrustration('otro')
              }}
              className='h-8 text-xs flex-1 min-w-0'
            />
          </div>
        </RadioGroup>
      </div>

      {/* Pregunta 8 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q8`)}</Label>
        <RadioGroup
          value={icebreakerBoostBelief}
          onValueChange={setIcebreakerBoostBelief}
          className='space-y-2 pt-1'
        >
          {renderOptions('q8', Q8, 'boost')}
        </RadioGroup>
        <div className='space-y-1.5 pt-2'>
          <Label htmlFor='ice-why' className='text-xs text-muted-foreground'>
            {t(`${BASE}.q8Why`)}
          </Label>
          <Input
            id='ice-why'
            type='text'
            placeholder={t(`${BASE}.q8WhyPlaceholder`)}
            value={icebreakerWhy}
            onChange={e => setIcebreakerWhy(e.target.value)}
            disabled={isSubmitting}
            className='h-10 text-xs'
          />
        </div>
      </div>

      {/* Pregunta 9 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q9`)}</Label>
        <RadioGroup
          value={betaContactConsent}
          onValueChange={setBetaContactConsent}
          className='space-y-2 pt-1'
        >
          {renderOptions('q9', Q9, 'beta')}
        </RadioGroup>
      </div>

      {/* Política de Privacidad (Privacy Policy) */}
      <PrivacySection
        privacyAccepted={privacyAccepted}
        onPrivacyChange={val => {
          setPrivacyAccepted(val)
          if (val) setPrivacyError(false)
        }}
        promotionalConsent={promotionalConsent}
        onPromotionalChange={setPromotionalConsent}
        privacyError={privacyError}
        disabled={isSubmitting}
      />

      {/* Botón de Envío */}
      <Button
        type='submit'
        disabled={isSubmitting}
        className='w-full h-auto min-h-12 py-3 whitespace-normal text-sm sm:text-base font-semibold bg-gradient-to-r from-blue-600 via-primary to-blue-600 hover:opacity-95 shadow-lg shadow-blue-500/20'
      >
        {isSubmitting ? (
          <>
            <div className='animate-spin rounded-full h-4 w-4 shrink-0 border-2 border-white border-t-transparent mr-2' />
            {t(`${BASE}.submitting`)}
          </>
        ) : (
          <>
            <Send className='h-4 w-4 shrink-0 mr-2' />
            {t(`${BASE}.submit`)}
          </>
        )}
      </Button>
    </form>
  )
}

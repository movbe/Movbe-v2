'use client'

import { Briefcase, Building2, Globe, Mail, Send, User } from 'lucide-react'
import React, { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/lib/hooks/use-toast'
import { waitlistService } from '@/lib/services/WaitlistService'
import { PrivacySection } from './PrivacySection'

interface CustomerFormProps {
  onSuccess: (data: { name: string; email: string }) => void
}

const BASE = 'waitlist.customer'

// Radio values are option keys; answers are saved in Spanish whatever the UI language
const Q2 = ['retail', 'food', 'services', 'events', 'adult']
const Q3 = ['censored', 'cpm', 'audience', 'time']
const Q4 = ['sales', 'branding', 'events', 'leads', 'mixed']
const Q5 = ['trust', 'approve', 'keep']
const Q6 = ['under1m', 'upTo3m', 'upTo6m', 'over6m']
const Q8 = ['yes', 'maybe', 'no']

const OPTION_ROW =
  'flex items-center space-x-2.5 p-2.5 rounded-lg hover:bg-muted/50 border border-transparent hover:border-border transition-colors'
const OPTION_LABEL = 'text-xs sm:text-sm cursor-pointer flex-1 font-normal'

export function CustomerForm({ onSuccess }: CustomerFormProps) {
  const { toast } = useToast()
  const { t, i18n } = useTranslation()
  const tEs = i18n.getFixedT('es')

  // Q1
  const [companyName, setCompanyName] = useState('')
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [websiteOrInstagram, setWebsiteOrInstagram] = useState('')

  // Q2
  const [category, setCategory] = useState('')
  const [categoryOther, setCategoryOther] = useState('')

  // Q3
  const [adFrustration, setAdFrustration] = useState('')
  const [adFrustrationOther, setAdFrustrationOther] = useState('')

  // Q4
  const [mainObjective, setMainObjective] = useState('')

  // Q5
  const [creativeAdaptation, setCreativeAdaptation] = useState('')

  // Q6
  const [budgetMonthly, setBudgetMonthly] = useState('')

  // Q7
  const [successMetric, setSuccessMetric] = useState('')

  // Q8
  const [vipWaitlistConsent, setVipWaitlistConsent] = useState('')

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

    if (!companyName.trim() || !contactName.trim() || !email.trim()) {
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
        description: t(`${BASE}.privacyRequired`),
        variant: 'destructive',
      })
      return
    }

    setIsSubmitting(true)
    setPrivacyError(false)

    try {
      await waitlistService.submitWaitlist({
        waitlistType: 'customer',
        name: `${contactName} (${companyName})`,
        email,
        privacyAccepted,
        promotionalConsent,
        responses: {
          companyName,
          contactName,
          websiteOrInstagram,
          category: category === 'otra' ? `Otra: ${categoryOther}` : answer('q2', category),
          adFrustration:
            adFrustration === 'otra' ? `Otra: ${adFrustrationOther}` : answer('q3', adFrustration),
          mainObjective: answer('q4', mainObjective),
          creativeAdaptation: answer('q5', creativeAdaptation),
          budgetMonthly: answer('q6', budgetMonthly),
          successMetric,
          vipWaitlistConsent: answer('q8', vipWaitlistConsent),
        },
      })

      toast({
        title: t(`${BASE}.successTitle`),
        description: t(`${BASE}.successBody`),
      })
      onSuccess({ name: contactName || companyName, email })
    } catch {
      toast({
        title: t('waitlist.fields.savedTitle'),
        description: t(`${BASE}.savedBody`),
      })
      onSuccess({ name: contactName || companyName, email })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-8'>
      {/* Encabezado del Formulario */}
      <div className='p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-primary/10 to-transparent border border-emerald-500/20 space-y-2'>
        <div className='flex items-center gap-2 text-emerald-500 font-bold text-xs uppercase tracking-wider'>
          <Briefcase className='h-4 w-4 shrink-0' />
          <span>{t(`${BASE}.eyebrow`)}</span>
        </div>
        <h3 className='text-lg sm:text-xl font-bold text-foreground'>{t(`${BASE}.title`)}</h3>
        <p className='text-xs sm:text-sm text-muted-foreground leading-relaxed'>
          {t(`${BASE}.intro`)}
        </p>
        <p className='text-xs sm:text-sm text-muted-foreground leading-relaxed pt-1'>
          <Trans
            i18nKey={`${BASE}.valueProp`}
            components={{ strong: <strong className='text-foreground' /> }}
          />
        </p>
        <p className='text-xs sm:text-sm text-muted-foreground leading-relaxed pt-0.5'>
          {t(`${BASE}.cta`)}
        </p>
      </div>

      {/* Pregunta 1 */}
      <div className='space-y-4 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q1`)}</Label>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
          <div className='space-y-2'>
            <Label
              htmlFor='cust-q1-company'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <Building2 className='h-3.5 w-3.5 shrink-0 text-primary' />{' '}
              {t(`${BASE}.companyLabel`)}
            </Label>
            <Input
              id='cust-q1-company'
              type='text'
              placeholder={t(`${BASE}.companyPlaceholder`)}
              value={companyName}
              onChange={e => setCompanyName(e.target.value)}
              required
              disabled={isSubmitting}
              className='h-10'
            />
          </div>

          <div className='space-y-2'>
            <Label
              htmlFor='cust-q1-contact'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <User className='h-3.5 w-3.5 shrink-0 text-primary' /> {t(`${BASE}.contactLabel`)}
            </Label>
            <Input
              id='cust-q1-contact'
              type='text'
              placeholder={t(`${BASE}.contactPlaceholder`)}
              value={contactName}
              onChange={e => setContactName(e.target.value)}
              required
              disabled={isSubmitting}
              className='h-10'
            />
          </div>
        </div>

        <div className='grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1'>
          <div className='space-y-2'>
            <Label
              htmlFor='cust-q1-email'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <Mail className='h-3.5 w-3.5 shrink-0 text-primary' /> {t(`${BASE}.emailLabel`)}
            </Label>
            <Input
              id='cust-q1-email'
              type='email'
              placeholder={t(`${BASE}.emailPlaceholder`)}
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              disabled={isSubmitting}
              className='h-10'
            />
          </div>

          <div className='space-y-2'>
            <Label
              htmlFor='cust-q1-web'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <Globe className='h-3.5 w-3.5 shrink-0 text-emerald-500' /> {t(`${BASE}.webLabel`)}
            </Label>
            <Input
              id='cust-q1-web'
              type='text'
              placeholder={t(`${BASE}.webPlaceholder`)}
              value={websiteOrInstagram}
              onChange={e => setWebsiteOrInstagram(e.target.value)}
              disabled={isSubmitting}
              className='h-10'
            />
          </div>
        </div>
      </div>

      {/* Pregunta 2 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q2`)}</Label>
        <RadioGroup value={category} onValueChange={setCategory} className='space-y-2 pt-1'>
          {renderOptions('q2', Q2, 'cat')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otra' id='cat-otra' />
            <Label
              htmlFor='cat-otra'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.otherFeminine')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q2OtherPlaceholder`)}
              value={categoryOther}
              onChange={e => {
                setCategoryOther(e.target.value)
                setCategory('otra')
              }}
              className='h-8 text-xs flex-1 min-w-0'
            />
          </div>
        </RadioGroup>
      </div>

      {/* Pregunta 3 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q3`)}</Label>
        <RadioGroup
          value={adFrustration}
          onValueChange={setAdFrustration}
          className='space-y-2 pt-1'
        >
          {renderOptions('q3', Q3, 'frust')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otra' id='frust-otra' />
            <Label
              htmlFor='frust-otra'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.otherFeminine')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q3OtherPlaceholder`)}
              value={adFrustrationOther}
              onChange={e => {
                setAdFrustrationOther(e.target.value)
                setAdFrustration('otra')
              }}
              className='h-8 text-xs flex-1 min-w-0'
            />
          </div>
        </RadioGroup>
      </div>

      {/* Pregunta 4 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q4`)}</Label>
        <RadioGroup
          value={mainObjective}
          onValueChange={setMainObjective}
          className='space-y-2 pt-1'
        >
          {renderOptions('q4', Q4, 'obj')}
        </RadioGroup>
      </div>

      {/* Pregunta 5 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q5`)}</Label>
        <RadioGroup
          value={creativeAdaptation}
          onValueChange={setCreativeAdaptation}
          className='space-y-2 pt-1'
        >
          {renderOptions('q5', Q5, 'adapt')}
        </RadioGroup>
      </div>

      {/* Pregunta 6 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q6`)}</Label>
        <RadioGroup
          value={budgetMonthly}
          onValueChange={setBudgetMonthly}
          className='space-y-2 pt-1'
        >
          {renderOptions('q6', Q6, 'budget')}
        </RadioGroup>
      </div>

      {/* Pregunta 7 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label htmlFor='cust-success-metric' className='text-sm sm:text-base font-semibold block'>
          {t(`${BASE}.q7`)}
        </Label>
        <Textarea
          id='cust-success-metric'
          placeholder={t('waitlist.fields.answerPlaceholder')}
          value={successMetric}
          onChange={e => setSuccessMetric(e.target.value)}
          disabled={isSubmitting}
          rows={3}
          className='resize-none text-sm'
        />
      </div>

      {/* Pregunta 8 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q8`)}</Label>
        <RadioGroup
          value={vipWaitlistConsent}
          onValueChange={setVipWaitlistConsent}
          className='space-y-2 pt-1'
        >
          {renderOptions('q8', Q8, 'vip')}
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
        className='w-full h-auto min-h-12 py-3 whitespace-normal text-sm sm:text-base font-semibold bg-gradient-to-r from-emerald-600 via-primary to-emerald-600 hover:opacity-95 shadow-lg shadow-emerald-500/20'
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

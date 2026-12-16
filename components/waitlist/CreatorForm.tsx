'use client'

import { Film, Link as LinkIcon, Mail, Send, User } from 'lucide-react'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/lib/hooks/use-toast'
import { waitlistService } from '@/lib/services/WaitlistService'
import { PrivacySection } from './PrivacySection'

interface CreatorFormProps {
  onSuccess: (data: { name: string; email: string }) => void
}

const BASE = 'waitlist.creator'

// Radio values are option keys; answers are saved in Spanish whatever the UI language
const Q2 = ['comedy', 'fitness', 'sensual', 'gaming']
const Q3 = ['upTo10k', 'upTo50k', 'upTo200k', 'over200k']
const Q4 = ['youtube', 'onlyfans', 'flagged', 'fairer']
const Q5 = ['yes', 'maybe', 'no']
const Q6 = ['yes', 'no']
const Q8 = ['yes', 'no']

const OPTION_ROW =
  'flex items-center space-x-2.5 p-2.5 rounded-lg hover:bg-muted/50 border border-transparent hover:border-border transition-colors'
const OPTION_LABEL = 'text-xs sm:text-sm cursor-pointer flex-1 font-normal'

export function CreatorForm({ onSuccess }: CreatorFormProps) {
  const { toast } = useToast()
  const { t, i18n } = useTranslation()
  const tEs = i18n.getFixedT('es')

  // Q1
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [socialLink, setSocialLink] = useState('')

  // Q2
  const [niche, setNiche] = useState('')
  const [nicheOther, setNicheOther] = useState('')

  // Q3
  const [audienceSize, setAudienceSize] = useState('')

  // Q4
  const [censorshipHistory, setCensorshipHistory] = useState('')
  const [censorshipOther, setCensorshipOther] = useState('')

  // Q5
  const [payPerViewWillingness, setPayPerViewWillingness] = useState('')

  // Q6
  const [pitchConsent, setPitchConsent] = useState('')

  // Q7
  const [biggestProblem, setBiggestProblem] = useState('')

  // Q8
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
        waitlistType: 'creator',
        name,
        email,
        privacyAccepted,
        promotionalConsent,
        responses: {
          socialLink,
          niche: niche === 'otro' ? `Otro: ${nicheOther}` : answer('q2', niche),
          audienceSize: answer('q3', audienceSize),
          censorshipHistory:
            censorshipHistory === 'otro'
              ? `Otro: ${censorshipOther}`
              : answer('q4', censorshipHistory),
          payPerViewWillingness: answer('q5', payPerViewWillingness),
          pitchConsent: answer('q6', pitchConsent),
          biggestProblem,
          betaContactConsent: answer('q8', betaContactConsent),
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
      <div className='p-4 rounded-xl bg-gradient-to-r from-purple-500/10 via-primary/10 to-transparent border border-purple-500/20 space-y-2'>
        <div className='flex items-center gap-2 text-purple-500 font-bold text-xs uppercase tracking-wider'>
          <Film className='h-4 w-4 shrink-0' />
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
              htmlFor='creator-q1-name'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <User className='h-3.5 w-3.5 text-primary' /> {t('waitlist.fields.name')}
            </Label>
            <Input
              id='creator-q1-name'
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
              htmlFor='creator-q1-email'
              className='text-xs text-muted-foreground flex items-center gap-1'
            >
              <Mail className='h-3.5 w-3.5 text-primary' /> {t('waitlist.fields.email')}
            </Label>
            <Input
              id='creator-q1-email'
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

        <div className='space-y-2 pt-1'>
          <Label
            htmlFor='creator-q1-social'
            className='text-xs text-muted-foreground flex items-center gap-1'
          >
            <LinkIcon className='h-3.5 w-3.5 shrink-0 text-purple-500' /> {t(`${BASE}.socialLabel`)}
          </Label>
          <Input
            id='creator-q1-social'
            type='text'
            placeholder={t(`${BASE}.socialPlaceholder`)}
            value={socialLink}
            onChange={e => setSocialLink(e.target.value)}
            disabled={isSubmitting}
            className='h-10'
          />
        </div>
      </div>

      {/* Pregunta 2 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q2`)}</Label>
        <RadioGroup value={niche} onValueChange={setNiche} className='space-y-2 pt-1'>
          {renderOptions('q2', Q2, 'niche')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otro' id='niche-otro' />
            <Label
              htmlFor='niche-otro'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.other')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q2OtherPlaceholder`)}
              value={nicheOther}
              onChange={e => {
                setNicheOther(e.target.value)
                setNiche('otro')
              }}
              className='h-8 text-xs flex-1 min-w-0'
            />
          </div>
        </RadioGroup>
      </div>

      {/* Pregunta 3 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q3`)}</Label>
        <RadioGroup value={audienceSize} onValueChange={setAudienceSize} className='space-y-2 pt-1'>
          {renderOptions('q3', Q3, 'audience')}
        </RadioGroup>
      </div>

      {/* Pregunta 4 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q4`)}</Label>
        <RadioGroup
          value={censorshipHistory}
          onValueChange={setCensorshipHistory}
          className='space-y-2 pt-1'
        >
          {renderOptions('q4', Q4, 'censor')}
          <div className='flex items-center space-x-2.5 p-2.5 rounded-lg border border-transparent'>
            <RadioGroupItem value='otro' id='censor-otro' />
            <Label
              htmlFor='censor-otro'
              className='text-xs sm:text-sm cursor-pointer font-normal shrink-0'
            >
              {t('waitlist.fields.other')}
            </Label>
            <Input
              placeholder={t(`${BASE}.q4OtherPlaceholder`)}
              value={censorshipOther}
              onChange={e => {
                setCensorshipOther(e.target.value)
                setCensorshipHistory('otro')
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
          value={payPerViewWillingness}
          onValueChange={setPayPerViewWillingness}
          className='space-y-2 pt-1'
        >
          {renderOptions('q5', Q5, 'ppv')}
        </RadioGroup>
      </div>

      {/* Pregunta 6 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q6`)}</Label>
        <RadioGroup value={pitchConsent} onValueChange={setPitchConsent} className='space-y-2 pt-1'>
          {renderOptions('q6', Q6, 'pitch')}
        </RadioGroup>
      </div>

      {/* Pregunta 7 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label
          htmlFor='creator-biggest-problem'
          className='text-sm sm:text-base font-semibold block'
        >
          {t(`${BASE}.q7`)}
        </Label>
        <Textarea
          id='creator-biggest-problem'
          placeholder={t('waitlist.fields.answerPlaceholder')}
          value={biggestProblem}
          onChange={e => setBiggestProblem(e.target.value)}
          disabled={isSubmitting}
          rows={3}
          className='resize-none text-sm'
        />
      </div>

      {/* Pregunta 8 */}
      <div className='space-y-3 p-4 rounded-xl bg-card border'>
        <Label className='text-sm sm:text-base font-semibold block'>{t(`${BASE}.q8`)}</Label>
        <RadioGroup
          value={betaContactConsent}
          onValueChange={setBetaContactConsent}
          className='space-y-2 pt-1'
        >
          {renderOptions('q8', Q8, 'contact')}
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
        className='w-full h-auto min-h-12 py-3 whitespace-normal text-sm sm:text-base font-semibold bg-gradient-to-r from-purple-600 via-primary to-purple-600 hover:opacity-95 shadow-lg shadow-purple-500/20'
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

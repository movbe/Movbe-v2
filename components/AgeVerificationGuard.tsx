'use client'

import { useTranslation } from 'react-i18next'

import { useAgeVerification } from '@/lib/hooks/useAgeVerification'

interface AgeVerificationGuardProps {
  children: React.ReactNode
  fallback?: React.ReactNode
}

export function AgeVerificationGuard({ children, fallback }: AgeVerificationGuardProps) {
  const { loading } = useAgeVerification()
  const { t } = useTranslation()

  // Show loading state
  if (loading) {
    return (
      fallback || (
        <div className='min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30'>
          <div className='text-center'>
            <div className='animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto'></div>
            <p className='mt-2 text-muted-foreground'>{t('auth.verifyingAuth')}</p>
          </div>
        </div>
      )
    )
  }

  // If age verification is needed, the hook will handle redirection
  // This component just renders children for verified users
  return <>{children}</>
}

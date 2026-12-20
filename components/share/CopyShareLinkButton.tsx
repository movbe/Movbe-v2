'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, type ButtonProps } from '@/components/ui/button'
import { useToast } from '@/lib/hooks/use-toast'

interface CopyShareLinkButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** Site path of the share, e.g. /p/abc123 */
  path: string
  onCopied?: () => void
}

export function CopyShareLinkButton({ path, onCopied, ...props }: CopyShareLinkButtonProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    const url = `${window.location.origin}${path}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // Clipboard blocked: show the link so it can still be copied by hand
      toast({ title: t('share.clip.copyFailed'), description: url, variant: 'destructive' })
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    onCopied?.()
  }

  return (
    <Button type='button' variant='outline' {...props} onClick={copy}>
      {copied ? <Check className='h-4 w-4 mr-2' /> : <Copy className='h-4 w-4 mr-2' />}
      {copied ? t('share.page.copied') : t('share.clip.copyLink')}
    </Button>
  )
}

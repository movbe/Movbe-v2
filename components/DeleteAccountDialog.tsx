'use client'

import { Loader2, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorMessage, usesPassword, type AppUser } from '@/lib/auth/session'
import { useToast } from '@/lib/hooks/use-toast'
import { deleteAccount } from '@/lib/services/AccountService'

export function DeleteAccountDialog({ user }: { user: AppUser }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const router = useRouter()
  const askPassword = usesPassword(user)
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onOpenChange = (next: boolean) => {
    if (deleting) return
    setOpen(next)
    setPassword('')
    setError(null)
  }

  const confirm = async () => {
    setDeleting(true)
    setError(null)
    try {
      await deleteAccount(user, password || undefined)
      toast({
        title: t('settings.accountDeleted'),
        description: t('settings.accountDeletedSuccess'),
      })
      router.push('/')
    } catch (err) {
      setError(authErrorMessage(err))
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant='destructive'>
          <Trash2 className='h-4 w-4 mr-2' />
          {t('common.delete')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('settings.deleteConfirmTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('settings.deleteConfirmDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <p className='text-sm text-muted-foreground'>{t('settings.deleteConfirmDetails')}</p>
        {askPassword && (
          <div className='space-y-1.5'>
            <Label htmlFor='delete-password'>{t('settings.currentPassword')}</Label>
            <Input
              id='delete-password'
              type='password'
              autoComplete='current-password'
              value={password}
              disabled={deleting}
              onChange={e => setPassword(e.target.value)}
            />
          </div>
        )}
        {error && (
          <p role='alert' className='text-sm text-destructive'>
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
          {/* Not AlertDialogAction: that closes the dialog before we know if it worked */}
          <Button
            variant='destructive'
            onClick={confirm}
            disabled={deleting || (askPassword && !password)}
          >
            {deleting && <Loader2 className='h-4 w-4 mr-2 animate-spin' />}
            {t('settings.confirmDeleteAccount')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

'use client'

import { Loader2, Users } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'

import { PageShell } from '@/components/billing/PageShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { authFetch } from '@/lib/auth/authFetch'

function JoinInner() {
  const token = useSearchParams().get('token') || ''
  const { user, loading } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const join = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch('/api/v1/team/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo unir al equipo.')
      router.push('/billing')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo unir al equipo.')
      setBusy(false)
    }
  }

  return (
    <PageShell>
      <Card className='text-center'>
        <CardHeader className='items-center space-y-3'>
          <Users className='h-10 w-10 text-primary' />
          <CardTitle>Te invitaron a un equipo Business de Movbe</CardTitle>
          <CardDescription>
            Al unirte tendrás todas las funciones Business: videos con voz ilimitados, links por
            destinatario y botones de acción. Tu equipo paga tu asiento.
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-3'>
          {!token ? (
            <p className='text-sm text-destructive'>El link de invitación está incompleto.</p>
          ) : loading ? (
            <Loader2 className='mx-auto h-5 w-5 animate-spin text-muted-foreground' />
          ) : !user ? (
            <div className='space-y-2'>
              <p className='text-sm text-muted-foreground'>
                Inicia sesión o crea tu cuenta, y luego vuelve a abrir este link.
              </p>
              <div className='flex justify-center gap-2'>
                <Button asChild>
                  <Link href='/auth/login'>Iniciar sesión</Link>
                </Button>
                <Button asChild variant='outline'>
                  <Link href='/auth/register'>Crear cuenta</Link>
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={join} disabled={busy} className='gap-2'>
              {busy && <Loader2 className='h-4 w-4 animate-spin' />}
              Unirme al equipo
            </Button>
          )}
          {error && <p className='text-sm text-destructive'>{error}</p>}
        </CardContent>
      </Card>
    </PageShell>
  )
}

export default function TeamJoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinInner />
    </Suspense>
  )
}

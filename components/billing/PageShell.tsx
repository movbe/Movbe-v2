'use client'

import type { ReactNode } from 'react'

import HeaderDynamic from '@/components/HeaderDynamic'
import Sidebar from '@/components/Sidebar'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

/** Header + sidebar layout shared by the pricing, billing and team pages. */
export function PageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const dispatch = useAppDispatch()
  return (
    <div className='flex flex-col min-h-screen'>
      <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
      <div className='flex flex-1 pt-16 sm:pt-20'>
        <Sidebar />
        <main
          className={`flex-1 p-4 md:p-8 mx-auto w-full space-y-6 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}
        >
          {children}
        </main>
      </div>
    </div>
  )
}

/** Formats an amount for the active language ('es' -> es-CO, 'en' -> en-US). */
export function formatMoney(amount: number, currency: string, language = 'es'): string {
  try {
    return new Intl.NumberFormat(language.startsWith('en') ? 'en-US' : 'es-CO', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'COP' ? 0 : 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount}`
  }
}

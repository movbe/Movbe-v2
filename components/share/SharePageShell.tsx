'use client'

import HeaderDynamic from '@/components/HeaderDynamic'
import Sidebar from '@/components/Sidebar'
import { useAppDispatch } from '@/lib/store/hooks'
import { toggleSidebar } from '@/lib/store/slices/sidebarSlice'

/** Standard site header + sidebar around the public voice preview page */
export function SharePageShell({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch()
  return (
    <div className='flex flex-col min-h-screen'>
      <HeaderDynamic onMenuClick={() => dispatch(toggleSidebar())} />
      <div className='flex flex-1 pt-16 sm:pt-20'>
        <Sidebar />
        <main className='flex-1 min-w-0 p-4 md:p-8'>{children}</main>
      </div>
    </div>
  )
}

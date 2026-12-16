'use client'

import HeaderDesktop from './HeaderDesktop'
import HeaderMobile from './HeaderMobile'

/**
 * Both headers are rendered and CSS picks one, so phones never flash the desktop header
 * while JavaScript loads (the old width check only ran after hydration).
 */
export default function HeaderDynamic({
  visible = true,
  onMenuClick,
}: {
  visible?: boolean
  onMenuClick?: () => void
}) {
  return (
    <>
      <div className='md:hidden'>
        <HeaderMobile visible={visible} onMenuClick={onMenuClick} />
      </div>
      <div className='hidden md:block'>
        <HeaderDesktop visible={visible} onMenuClick={onMenuClick} />
      </div>
    </>
  )
}

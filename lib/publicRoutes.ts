/**
 * Pages anyone can open without signing in. Used by both the login redirect
 * (ClientLayout) and the age-verification redirect (useAgeVerification), so the two can't
 * drift apart: share recipients (/v, /p) must never be sent to the login page.
 */
const PUBLIC_PATHS = new Set([
  '/',
  '/auth/login',
  '/auth/register',
  '/auth/recovery',
  '/auth/reset',
  '/auth/verify-age',
  '/auth/logout',
  '/terms',
  '/privacy',
  '/contact',
  '/waitlist',
  '/explore',
  '/about',
  '/watch',
  '/search',
  '/profile',
  '/share',
  '/pricing',
  '/team/join',
])

const PUBLIC_PREFIXES = ['/watch/', '/profile/', '/v/', '/p/']

export function isPublicRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

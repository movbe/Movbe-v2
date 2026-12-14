import type { Session, User } from '@supabase/supabase-js'

import { createTemporarySupabase, getSupabase } from '@/lib/supabase/client'

/** The signed-in user as the interface sees it. */
export interface AppUser {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  /** 'email', 'google'... */
  providers: string[]
}

export interface AuthState {
  user: AppUser | null
  /** Password accepted, but the authenticator code is still missing: not signed in yet */
  needsSecondFactor: boolean
}

export function toAppUser(user: User): AppUser {
  const meta = user.user_metadata ?? {}
  const providers = user.identities?.map(i => i.provider) ?? user.app_metadata?.providers ?? []
  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: meta.full_name || meta.name || null,
    photoURL: meta.avatar_url || null,
    providers,
  }
}

async function readState(session: Session | null): Promise<AuthState> {
  if (!session) return { user: null, needsSecondFactor: false }
  const { data } = await getSupabase().auth.mfa.getAuthenticatorAssuranceLevel()
  const needsSecondFactor = data?.currentLevel === 'aal1' && data.nextLevel === 'aal2'
  return { user: needsSecondFactor ? null : toAppUser(session.user), needsSecondFactor }
}

/** Calls back with the current state and on every change. Returns the unsubscribe function. */
export function onAuthChange(callback: (state: AuthState) => void): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    // Supabase holds a lock during this event: calling it again must wait until it returns
    setTimeout(() => {
      readState(session)
        .then(callback)
        .catch(() => callback({ user: null, needsSecondFactor: false }))
    }, 0)
  })
  return () => data.subscription.unsubscribe()
}

const pageUrl = (path: string) => `${window.location.origin}${path}`

export async function signIn(email: string, password: string): Promise<AuthState> {
  const { data, error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
  return readState(data.session)
}

/** Leaves the site for Google and comes back to the login page, which finishes the sign-in. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: pageUrl('/auth/login'),
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error) throw error
}

export interface SignUpDetails {
  email: string
  password: string
  firstName: string
  lastName: string
  dateOfBirth: string
  termsAccepted: boolean
}

export async function signUp(details: SignUpDetails): Promise<void> {
  const { data, error } = await getSupabase().auth.signUp({
    email: details.email,
    password: details.password,
    options: {
      emailRedirectTo: pageUrl('/auth/login'),
      // Copied to the private profile on first sign-in (lib/account/profile.ts)
      data: {
        full_name: `${details.firstName} ${details.lastName}`.trim(),
        first_name: details.firstName,
        last_name: details.lastName,
        date_of_birth: details.dateOfBirth,
        terms_accepted: details.termsAccepted,
      },
    },
  })
  if (error) throw error
  // Supabase answers like this, without an error, when the email already has an account
  if (data.user && data.user.identities?.length === 0) {
    throw new Error('Este correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.')
  }
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  if (error) throw error
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: pageUrl('/auth/reset'),
  })
  if (error) throw error
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await getSupabase().auth.updateUser({ password })
  if (error) throw error
}

/** Checks the password in a throwaway session and returns that fresh session's token. */
export async function confirmPassword(email: string, password: string): Promise<string> {
  const temporary = createTemporarySupabase()
  const { data, error } = await temporary.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data.session.access_token
}

export async function changePassword(
  user: AppUser,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (!user.email) throw new Error('No se pudo obtener el correo de la cuenta.')
  await confirmPassword(user.email, currentPassword)
  await setNewPassword(newPassword)
}

export const usesPassword = (user: AppUser) => user.providers.includes('email')

// ---------------------------------------------------------------------------
// Two-step verification with an authenticator app
// ---------------------------------------------------------------------------

export async function hasSecondFactor(): Promise<boolean> {
  const { data, error } = await getSupabase().auth.mfa.listFactors()
  if (error) throw error
  return data.totp.length > 0
}

export interface Enrollment {
  factorId: string
  /** SVG data URL to scan */
  qrCode: string
  /** The same key, to type by hand */
  secret: string
}

export async function startEnrollment(): Promise<Enrollment> {
  const { mfa } = getSupabase().auth
  // Clear attempts that were never finished, or Supabase refuses a new one
  const { data: factors } = await mfa.listFactors()
  for (const factor of factors?.all ?? []) {
    if (factor.status === 'unverified') await mfa.unenroll({ factorId: factor.id })
  }
  const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Movbe' })
  if (error) throw error
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
}

/** Finishes enrolling a factor, or completes the second step of a sign-in. */
export async function verifyCode(code: string, factorId?: string): Promise<void> {
  const { mfa } = getSupabase().auth
  let id = factorId
  if (!id) {
    const { data, error } = await mfa.listFactors()
    if (error) throw error
    id = data.totp[0]?.id
  }
  if (!id) throw new Error('Esta cuenta no tiene verificación en dos pasos.')
  const { error } = await mfa.challengeAndVerify({ factorId: id, code })
  if (error) throw error
}

export async function removeSecondFactor(): Promise<void> {
  const { mfa } = getSupabase().auth
  const { data, error } = await mfa.listFactors()
  if (error) throw error
  for (const factor of data.totp) {
    const { error: removeError } = await mfa.unenroll({ factorId: factor.id })
    if (removeError) throw removeError
  }
  // The token still says "two steps"; refresh it to match
  await getSupabase().auth.refreshSession()
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed:
    'Debes verificar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada.',
  user_already_exists: 'Este correo ya tiene una cuenta.',
  email_exists: 'Este correo ya tiene una cuenta.',
  email_address_invalid: 'El correo no es válido.',
  weak_password: 'La contraseña es muy débil.',
  same_password: 'La nueva contraseña debe ser diferente a la actual.',
  over_email_send_rate_limit: 'Enviamos demasiados correos. Intenta de nuevo más tarde.',
  over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.',
  user_banned: 'Esta cuenta está deshabilitada.',
  signup_disabled: 'El registro está deshabilitado por ahora.',
  mfa_verification_failed: 'El código no es correcto o ya venció.',
  mfa_challenge_expired: 'El código ya venció. Escribe el nuevo.',
  insufficient_aal: 'Primero completa la verificación en dos pasos.',
  session_not_found: 'Tu sesión terminó. Vuelve a iniciar sesión.',
  otp_expired: 'El enlace ya venció. Solicita uno nuevo.',
}

/** A message for the user; our own errors already carry one. */
export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code
  if (code && MESSAGES[code]) return MESSAGES[code]
  const isSupabaseError = Boolean(error && typeof error === 'object' && '__isAuthError' in error)
  if (error instanceof Error && !isSupabaseError) return error.message
  return 'No pudimos completar la acción. Intenta de nuevo.'
}

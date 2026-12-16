import { translate } from '@/lib/i18n'

/**
 * Translation keys for common error messages (lib/i18n/locales/<lang>/errors.json).
 * Server code should resolve these with getServerT(); browser code can use ERROR_MESSAGES.
 */
export const ERROR_MESSAGE_KEYS = {
  AUTH: {
    INVALID_CREDENTIALS: 'errors.auth.invalidCredentials',
    USER_NOT_FOUND: 'errors.auth.userNotFound',
    EMAIL_ALREADY_EXISTS: 'errors.auth.emailAlreadyExists',
    WEAK_PASSWORD: 'errors.auth.weakPassword',
    NETWORK_ERROR: 'errors.auth.networkError',
    UNAUTHORIZED: 'errors.auth.unauthorized',
  },

  USER: {
    NOT_FOUND: 'errors.user.notFound',
    UPDATE_FAILED: 'errors.user.updateFailed',
    DELETE_FAILED: 'errors.user.deleteFailed',
    AVATAR_UPLOAD_FAILED: 'errors.user.avatarUploadFailed',
  },

  VIDEO: {
    NOT_FOUND: 'errors.video.notFound',
    UPLOAD_FAILED: 'errors.video.uploadFailed',
    INVALID_FORMAT: 'errors.video.invalidFormat',
    FILE_TOO_LARGE: 'errors.video.fileTooLarge',
    PROCESSING_ERROR: 'errors.video.processingError',
  },

  COMMENTS: {
    EMPTY_CONTENT: 'errors.comments.emptyContent',
    CREATE_FAILED: 'errors.comments.createFailed',
    UPDATE_FAILED: 'errors.comments.updateFailed',
    DELETE_FAILED: 'errors.comments.deleteFailed',
  },

  GENERAL: {
    NETWORK_ERROR: 'errors.general.networkError',
    SERVER_ERROR: 'errors.general.serverError',
    VALIDATION_ERROR: 'errors.general.validationError',
    PERMISSION_DENIED: 'errors.general.permissionDenied',
    RATE_LIMIT_EXCEEDED: 'errors.general.rateLimitExceeded',
  },

  FORMS: {
    REQUIRED_FIELD: 'errors.forms.requiredField',
    INVALID_EMAIL: 'errors.forms.invalidEmail',
    PASSWORD_TOO_SHORT: 'errors.forms.passwordTooShort',
    PASSWORDS_DONT_MATCH: 'errors.forms.passwordsDontMatch',
  },
} as const

type Translated<T> = { readonly [K in keyof T]: T[K] extends string ? string : Translated<T[K]> }

/** Same shape as the keys, but each read returns the message in the current language. */
function translated<T extends object>(keys: T): Translated<T> {
  const result = {} as Record<string, unknown>
  for (const [name, value] of Object.entries(keys)) {
    if (typeof value === 'string') {
      Object.defineProperty(result, name, { enumerable: true, get: () => translate(value) })
    } else {
      result[name] = translated(value as object)
    }
  }
  return result as Translated<T>
}

/**
 * Messages resolved when read (browser: the visitor's language; server: Spanish).
 * In server handlers prefer `getServerT()(ERROR_MESSAGE_KEYS...)` to follow the visitor's language.
 */
export const ERROR_MESSAGES = translated(ERROR_MESSAGE_KEYS)

export type ErrorMessage = typeof ERROR_MESSAGES

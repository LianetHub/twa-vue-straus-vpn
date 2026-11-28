import { errorMessage } from '@/utils/error-messages'

/** Класс сбоя для UI. Текст наружу берётся из словаря, не из ответа сервера. */
export type ErrorKind =
  | 'offline'
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'client'
  | 'server'

export class AppError extends Error {
  readonly kind: ErrorKind

  constructor(kind: ErrorKind) {
    super(errorMessage(kind))
    this.name = 'AppError'
    this.kind = kind
  }
}

/** Любой неизвестный сбой сводится к AppError. Сырой текст исключения не сохраняется. */
export function toAppError(cause: unknown): AppError {
  if (cause instanceof AppError) return cause
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new AppError('offline')
  }
  if (cause instanceof TypeError) return new AppError('network')
  return new AppError('client')
}

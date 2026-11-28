import { ref } from 'vue'
import { toAppError, type AppError } from '@/types/error'

/** 401 не чистит сторы и не уводит на логин. Экран читает этот флаг. */
export const sessionRejected = ref(false)

export function captureError(cause: unknown): AppError {
  const error = toAppError(cause)
  if (error.kind === 'unauthorized') sessionRejected.value = true
  return error
}

import { AppError } from '@/types/error'

/** Черновик ТЗ, заменить ответом Salebot. */

export type MockOperation =
  | 'user'
  | 'subscription'
  | 'renew'
  | 'gift'
  | 'tariffs'
  | 'createPayment'
  | 'paymentStatus'
  | 'topup'
  | 'history'
  | 'referral'
  | 'withdraw'

function faultMap(): Record<MockOperation, boolean> {
  return {
    user: false,
    subscription: false,
    renew: false,
    gift: false,
    tariffs: false,
    createPayment: false,
    paymentStatus: false,
    topup: false,
    history: false,
    referral: false,
    withdraw: false,
  }
}

/** Включить флаг, чтобы метод мока вернул ошибку сервера. По умолчанию сбоев нет. */
export const mockFailures: Record<MockOperation, boolean> = faultMap()

/** Таймаут без ожидания 15 секунд: экран «медленное соединение». */
export const mockTimeouts: Record<MockOperation, boolean> = faultMap()

/** 401: экран «откройте приложение заново», сторы не очищаются. */
export const mockUnauthorized: Record<MockOperation, boolean> = faultMap()

/**
 * Какой черновик отдавать при следующем чтении.
 * Числа в профилях заданы литералами, клиент их не складывает.
 */
export const mockSession = {
  paid: false,
  toppedUp: false,
  withdrawn: false,
}

const MOCK_DELAY_MS = 400

export async function settle(operation: MockOperation): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, MOCK_DELAY_MS)
  })
  if (mockUnauthorized[operation]) throw new AppError('unauthorized')
  if (mockTimeouts[operation]) throw new AppError('timeout')
  if (mockFailures[operation]) throw new AppError('server')
}

import { findMockTariff } from '@/mocks/tariffs'
import { mockSession, settle } from '@/mocks/runtime'
import { AppError } from '@/types/error'
import type {
  CreatePaymentInput,
  CreateTopupInput,
  Payment,
  PaymentHistoryItem,
  PaymentStatus,
} from '@/types/payment'

/** Черновик ТЗ, заменить ответом Salebot. */

/**
 * Согласовать.
 * null — заказчик ещё не задал минимум, поле проверяет только положительное число.
 */
export const MIN_TOPUP_RUB: number | null = null

/** false — в истории есть операции. true — пустой список. */
export const MOCK_HISTORY_EMPTY = false

/**
 * Итог оплаты с баланса. С балансом пользователя не сравнивается.
 * failed — отказ «недостаточно средств» статусом, без расчёта на клиенте.
 */
export const MOCK_BALANCE_PAYMENT: 'succeeded' | 'failed' = 'succeeded'

/**
 * Какой статус вернёт проверка платежа Stars или USDT.
 * succeeded — сначала «обрабатывается», следующая проверка завершает оплату.
 * failed, cancelled, status_unknown или processing — первая проверка сразу ставит этот статус.
 */
export const MOCK_REFRESH_STATUS: PaymentStatus = 'succeeded'

const mockPaymentHistory: PaymentHistoryItem[] = [
  {
    id: 'h1',
    createdAt: '2026-11-02T12:00:00.000Z',
    tariffTitle: '1 месяц',
    amountRub: 99,
    method: 'balance',
    status: 'succeeded',
  },
  {
    id: 'h2',
    createdAt: '2026-10-15T09:30:00.000Z',
    tariffTitle: '3 месяца',
    amountRub: 249,
    method: 'stars',
    status: 'succeeded',
  },
  {
    id: 'h3',
    createdAt: '2026-09-01T18:00:00.000Z',
    tariffTitle: '12 месяцев',
    amountRub: 790,
    method: 'usdt',
    status: 'failed',
  },
]

export const mockPaymentHistoryEmpty: PaymentHistoryItem[] = []

let paymentSeq = 0
let currentPayment: Payment | null = null

function nextId(prefix: string): string {
  paymentSeq += 1
  return `${prefix}-${paymentSeq}`
}

export async function getMockHistory(): Promise<PaymentHistoryItem[]> {
  await settle('history')
  return MOCK_HISTORY_EMPTY ? mockPaymentHistoryEmpty : mockPaymentHistory
}

export async function createMockPayment(input: CreatePaymentInput): Promise<Payment> {
  await settle('createPayment')
  const tariff = findMockTariff(input.tariffId)
  if (!tariff) throw new AppError('client')

  const status: PaymentStatus =
    input.method === 'balance' ? MOCK_BALANCE_PAYMENT : 'pending'
  const payment: Payment = {
    id: nextId('pay-mock'),
    tariffId: tariff.id,
    tariffTitle: tariff.title,
    amountRub: tariff.discountPriceRub,
    amountUsdt: input.method === 'usdt' ? tariff.priceUsdt : null,
    method: input.method,
    status,
    payUrl: input.method === 'balance' ? null : 'https://example.com/pay/mock',
    createdAt: new Date().toISOString(),
  }
  if (status === 'succeeded') mockSession.paid = true
  currentPayment = payment
  return payment
}

export async function getMockPayment(id: string): Promise<Payment> {
  await settle('paymentStatus')
  if (!currentPayment || currentPayment.id !== id) {
    throw new AppError('client')
  }
  if (currentPayment.status !== 'pending' && currentPayment.status !== 'processing') {
    return currentPayment
  }

  const next: PaymentStatus =
    currentPayment.status === 'pending' && MOCK_REFRESH_STATUS === 'succeeded'
      ? 'processing'
      : MOCK_REFRESH_STATUS
  currentPayment = { ...currentPayment, status: next }
  if (next === 'succeeded') {
    if (currentPayment.tariffId) mockSession.paid = true
    else mockSession.toppedUp = true
  }
  return currentPayment
}

export async function createMockTopup(input: CreateTopupInput): Promise<Payment> {
  await settle('topup')
  if (input.amountRub <= 0) throw new AppError('client')
  const payment: Payment = {
    id: nextId('topup-mock'),
    tariffId: null,
    tariffTitle: 'Пополнение',
    amountRub: input.amountRub,
    amountUsdt: null,
    method: input.method,
    status: 'pending',
    payUrl: 'https://example.com/topup/mock',
    createdAt: new Date().toISOString(),
  }
  currentPayment = payment
  return payment
}

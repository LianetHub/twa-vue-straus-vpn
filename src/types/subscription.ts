import type { PaymentMethod } from '@/types/payment'

export type SubscriptionStatus = 'active' | 'inactive'

export interface Subscription {
  status: SubscriptionStatus
  /** ISO-дата окончания. null, если действующей подписки нет. */
  endsAt: string | null
  deviceLimit: number
  devicesConnected: number
  vpnKey: string | null
}

export interface RenewInput {
  tariffId: string
}

export interface GiftInput {
  tariffId: string
  username: string
  method: PaymentMethod
}

/** Готовые поля ответа. Клиент из них скидку не считает. */
export interface GiftResult {
  tariffTitle: string
  amountRub: number
  recipient: string
}

const MS_PER_DAY = 86_400_000

function localDay(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Календарные дни до `endsAt`. null, если даты нет. В день окончания — 0. */
export function remainingDays(endsAt: string | null, now = new Date()): number | null {
  if (endsAt === null || endsAt === '') return null
  const end = new Date(endsAt)
  if (Number.isNaN(end.getTime())) return null
  const days = Math.round((localDay(end) - localDay(now)) / MS_PER_DAY)
  return Math.max(0, days)
}

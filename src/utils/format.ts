import type { PaymentMethod, PaymentStatus } from '@/types/payment'

const amountFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 0,
})

const untilDateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const usdtFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})

const methodLabels: Record<PaymentMethod, string> = {
  balance: 'С баланса',
  stars: 'Telegram Stars',
  usdt: 'USDT через CryptoBot',
}

const historyMethodLabels: Record<PaymentMethod, string> = {
  balance: 'Баланс',
  stars: 'Telegram Stars',
  usdt: 'USDT',
}

const statusLabels: Record<PaymentStatus, string> = {
  pending: 'Ожидание',
  processing: 'Обрабатывается',
  succeeded: 'Оплачено',
  failed: 'Ошибка',
  cancelled: 'Отменён',
  status_unknown: 'Статус неизвестен',
}

export function formatRub(amount: number): string {
  return `${amountFormat.format(amount)} ₽`
}

/** Подпись способа на экранах оплаты. */
export function paymentMethodLabel(method: PaymentMethod): string {
  return methodLabels[method]
}

/** Подпись способа в истории платежей. */
export function historyMethodLabel(method: PaymentMethod): string {
  return historyMethodLabels[method]
}

export function paymentStatusLabel(status: PaymentStatus): string {
  return statusLabels[status]
}

export function paymentStatusTone(
  status: PaymentStatus,
): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'succeeded':
      return 'success'
    case 'pending':
    case 'processing':
    case 'status_unknown':
      return 'warning'
    case 'failed':
      return 'danger'
    case 'cancelled':
      return 'neutral'
  }
}

/** Цена USDT как пришла с тарифа, без пересчёта из рублей. */
export function formatUsdt(amount: number): string {
  return `${usdtFormat.format(amount)} USDT`
}

function longDateParts(iso: string): { day: string; month: string; year: string } | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = untilDateFormat.formatToParts(date)
  const day = parts.find((part) => part.type === 'day')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const year = parts.find((part) => part.type === 'year')?.value
  if (!day || !month || !year) return null
  return { day, month, year }
}

/** «До 28 ноября 2026». null, если строка не дата. */
export function formatUntil(iso: string): string | null {
  const parts = longDateParts(iso)
  if (!parts) return null
  return `До ${parts.day} ${parts.month} ${parts.year}`
}

/** «2 ноября 2026». null, если строка не дата. */
export function formatPaymentDate(iso: string): string | null {
  const parts = longDateParts(iso)
  if (!parts) return null
  return `${parts.day} ${parts.month} ${parts.year}`
}

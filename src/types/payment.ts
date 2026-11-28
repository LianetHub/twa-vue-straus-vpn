export type PaymentMethod = 'balance' | 'stars' | 'usdt'

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'status_unknown'

export interface Tariff {
  id: string
  months: number
  /** Подпись периода с сервера, например «3 месяца». */
  title: string
  priceRub: number
  discountPriceRub: number
  /** Цена в USDT как пришла с сервера. В рубли не переводится. */
  priceUsdt: number
}

export interface PaymentHistoryItem {
  id: string
  createdAt: string
  tariffTitle: string
  amountRub: number
  method: PaymentMethod
  status: PaymentStatus
}

export interface Payment {
  id: string
  tariffId: string | null
  tariffTitle: string
  amountRub: number
  amountUsdt: number | null
  method: PaymentMethod
  status: PaymentStatus
  payUrl: string | null
  createdAt: string
}

/** Сумму клиент не передаёт: её определяет сервер по тарифу. */
export interface CreatePaymentInput {
  tariffId: string
  method: PaymentMethod
}

/** Пополнение баланса балансом невозможно. */
export interface CreateTopupInput {
  amountRub: number
  method: Exclude<PaymentMethod, 'balance'>
}

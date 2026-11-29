export type PaymentMethod = 'stars' | 'usdt' | 'balance'
export type OrderInput = { kind: 'subscription' | 'gift'; tariffId: string; method: PaymentMethod }
  | { kind: 'topup'; amountStars: number; method: 'stars' }
export interface Order {
 id: string
 kind: 'subscription' | 'gift' | 'topup' | 'redemption'
 tariffId: string | null
 method: PaymentMethod | 'gift'
 status: 'pending' | 'paid' | 'awaiting_key' | 'fulfilled' | 'cancelled' | 'expired'
 amount: number
 currency: 'XTR' | 'USDT'
 invoiceUrl: string | null
 invoiceId?: string | null
 giftUrl: string | null
 createdAt: string
}
export type CommerceResult = { order: Order; error?: never } | { error: string; order?: never }
export type CommerceCommand = { action: 'order.create' | 'order.get' | 'gift.claim'; requestId: string; args: Record<string, string | number> }

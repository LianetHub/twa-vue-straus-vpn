import { request } from '@/services/api'
import type { GiftInput, GiftResult, RenewInput, Subscription } from '@/types/subscription'

export interface SubscriptionService {
  getCurrent(): Promise<Subscription>
  renew(input: RenewInput): Promise<Subscription>
  gift(input: GiftInput): Promise<GiftResult>
}

export const subscriptionService: SubscriptionService = {
  async getCurrent() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockSubscription } = await import('@/mocks/subscription')
      return getMockSubscription()
    }
    return request<Subscription>('/api/subscription')
  },

  async renew(input) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { renewMockSubscription } = await import('@/mocks/subscription')
      return renewMockSubscription(input)
    }
    return request<Subscription>('/api/subscription/renew', { body: input })
  },

  async gift(input) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { giftMockSubscription } = await import('@/mocks/subscription')
      return giftMockSubscription(input)
    }
    return request<GiftResult>('/api/subscription/gift', { body: input })
  },
}

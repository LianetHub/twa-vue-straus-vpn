import { request } from '@/services/api'
import type { ReferralStats } from '@/types/referral'

export interface ReferralService {
  getStats(): Promise<ReferralStats>
  withdraw(): Promise<ReferralStats>
}

export const referralService: ReferralService = {
  async getStats() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockReferralStats } = await import('@/mocks/referrals')
      return getMockReferralStats()
    }
    return request<ReferralStats>('/api/referrals')
  },

  async withdraw() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { withdrawMockReferral } = await import('@/mocks/referrals')
      return withdrawMockReferral()
    }
    return request<ReferralStats>('/api/referrals/withdraw', { method: 'POST' })
  },
}

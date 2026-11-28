import { mockSession, settle } from '@/mocks/runtime'
import { AppError } from '@/types/error'
import type { ReferralStats } from '@/types/referral'

/** Черновик ТЗ, заменить ответом Salebot. */
/** true — нулевая статистика для пустого состояния экрана. */
export const MOCK_REFERRAL_EMPTY = false

const mockReferralLink = 'https://t.me/straus_vpn_bot?start=ref_1001'

const mockReferralFilled: ReferralStats = {
  link: mockReferralLink,
  invited: 4,
  paid: 2,
  accruedRub: 300,
  availableRub: 150,
}

export const mockReferralEmpty: ReferralStats = {
  link: mockReferralLink,
  invited: 0,
  paid: 0,
  accruedRub: 0,
  availableRub: 0,
}

/** Готовые числа после вывода. Клиент доступную сумму сам не вычитает. */
const mockReferralWithdrawn: ReferralStats = {
  link: mockReferralLink,
  invited: 4,
  paid: 2,
  accruedRub: 300,
  availableRub: 0,
}

export async function getMockReferralStats(): Promise<ReferralStats> {
  await settle('referral')
  if (MOCK_REFERRAL_EMPTY) return mockReferralEmpty
  if (mockSession.withdrawn) return mockReferralWithdrawn
  return mockReferralFilled
}

export async function withdrawMockReferral(): Promise<ReferralStats> {
  await settle('withdraw')
  if (MOCK_REFERRAL_EMPTY) throw new AppError('client')
  mockSession.withdrawn = true
  return mockReferralWithdrawn
}

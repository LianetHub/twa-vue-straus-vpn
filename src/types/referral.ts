import type { BonusBalance } from '@/types/user'

/**
 * Подпись ставки для экрана.
 * Клиент на это значение чужие платежи не умножает: процент считает сервер.
 */
export const REFERRAL_REWARD_LABEL = '30%'

export interface ReferralStats extends BonusBalance {
  link: string | null
  invited: number
  paid: number
}

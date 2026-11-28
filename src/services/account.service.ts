import { request } from '@/services/api'
import type { AccountSnapshot, BotTariff } from '@/types/account'

export const useMocks = __VISUAL_PREVIEW__ || (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true')

export async function getAccount(): Promise<AccountSnapshot> {
  if (useMocks) return (await import('@/mocks/account')).getMockAccount()
  return request<AccountSnapshot>('/api/user/profile')
}

export async function getTariffs(): Promise<BotTariff[]> {
  if (useMocks) return (await import('@/mocks/account')).getMockBotTariffs()
  return request<BotTariff[]>('/api/tariffs')
}

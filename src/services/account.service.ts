import { request } from '@/services/api'
import type { AccountSnapshot, BotTariff } from '@/types/account'

export async function getAccount(): Promise<AccountSnapshot> {
  return request<AccountSnapshot>('/api/user/profile')
}

export async function getTariffs(): Promise<BotTariff[]> {
  return request<BotTariff[]>('/api/tariffs')
}

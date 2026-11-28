import { findMockTariff } from '@/mocks/tariffs'
import { mockSession, settle } from '@/mocks/runtime'
import { AppError } from '@/types/error'
import type { GiftInput, GiftResult, RenewInput, Subscription } from '@/types/subscription'

/** Черновик ТЗ, заменить ответом Salebot. */
/** false — главная и профиль без подписки и без ключа. */
export const MOCK_SUBSCRIPTION_ACTIVE = true

/** false — у активной подписки есть ключ. true — ключ ещё не выдан. */
export const MOCK_VPN_KEY_EMPTY = false

const mockVpnKey =
  'vmess://eyJ2IjoiMiIsInBzIjoiU1RSQVVTIiwiYWRkIjoiZXhhbXBsZS5pbnZhbGlkIiwicG9ydCI6IjQ0MyIsImlkIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwiYWlkIjoiMCIsInNjeSI6ImF1dG8iLCJuZXQiOiJ0Y3AiLCJ0eXBlIjoibm9uZSIsInRscyI6InRscyJ9'

function issuedVpnKey(status: Subscription['status']): string | null {
  if (status !== 'active' || MOCK_VPN_KEY_EMPTY) return null
  return mockVpnKey
}

function isoInDays(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString()
}

const mockSubscriptionActive: Subscription = {
  status: 'active',
  endsAt: isoInDays(30),
  deviceLimit: 2,
  devicesConnected: 0,
  vpnKey: mockVpnKey,
}

const mockSubscriptionInactive: Subscription = {
  status: 'inactive',
  endsAt: null,
  deviceLimit: 2,
  devicesConnected: 0,
  vpnKey: null,
}

/** Другая дата из черновика. Клиент к ней месяцы тарифа не прибавляет. */
const mockSubscriptionRenewed: Subscription = {
  status: 'active',
  endsAt: isoInDays(60),
  deviceLimit: 2,
  devicesConnected: 0,
  vpnKey: mockVpnKey,
}

export async function getMockSubscription(): Promise<Subscription> {
  await settle('subscription')
  const base = mockSession.paid
    ? mockSubscriptionRenewed
    : MOCK_SUBSCRIPTION_ACTIVE
      ? mockSubscriptionActive
      : mockSubscriptionInactive
  return { ...base, vpnKey: issuedVpnKey(base.status) }
}

export async function renewMockSubscription(input: RenewInput): Promise<Subscription> {
  await settle('renew')
  if (!findMockTariff(input.tariffId)) {
    throw new AppError('client')
  }
  mockSession.paid = true
  return { ...mockSubscriptionRenewed, vpnKey: issuedVpnKey(mockSubscriptionRenewed.status) }
}

export async function giftMockSubscription(input: GiftInput): Promise<GiftResult> {
  await settle('gift')
  const tariff = findMockTariff(input.tariffId)
  const recipient = input.username.trim()
  if (!tariff || recipient === '') {
    throw new AppError('client')
  }
  return {
    tariffTitle: tariff.title,
    amountRub: tariff.discountPriceRub,
    recipient,
  }
}

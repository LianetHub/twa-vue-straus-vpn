import type { UserProfile } from '@/types/user'
import { mockSession, settle } from '@/mocks/runtime'

/** Черновик ТЗ, заменить ответом Salebot. */
const mockUser: UserProfile = {
  id: 1001,
  firstName: 'Алексей',
  username: 'alex',
  balanceRub: 500,
}

/** Черновик ответа после оплаты. Не разность цены и баланса. */
const mockUserPaid: UserProfile = {
  id: 1001,
  firstName: 'Алексей',
  username: 'alex',
  balanceRub: 100,
}

/** Черновик ответа после пополнения. */
const mockUserToppedUp: UserProfile = {
  id: 1001,
  firstName: 'Алексей',
  username: 'alex',
  balanceRub: 1500,
}

/** Черновик ответа после вывода бонусов. */
const mockUserWithdrawn: UserProfile = {
  id: 1001,
  firstName: 'Алексей',
  username: 'alex',
  balanceRub: 650,
}

export async function getMockProfile(): Promise<UserProfile> {
  await settle('user')
  if (mockSession.toppedUp) return mockUserToppedUp
  if (mockSession.withdrawn) return mockUserWithdrawn
  if (mockSession.paid) return mockUserPaid
  return mockUser
}

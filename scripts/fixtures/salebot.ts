/**
 * Временные ключи конверта. В кабинете Salebot таких имён нет.
 * Этап 16 заменит их на настоящие и не отдаст черновые имена в браузер.
 */
export const DRAFT_VARIABLE_KEYS = {
  balanceRub: 'draft_balance_rub',
  subscriptionStatus: 'draft_subscription_status',
  subscriptionEndsAt: 'draft_subscription_ends_at',
  deviceLimit: 'draft_device_limit',
  devicesConnected: 'draft_devices_connected',
  vpnKey: 'draft_vpn_key',
  tariffsJson: 'draft_tariffs_json',
  referralLink: 'draft_referral_link',
  referralInvited: 'draft_referral_invited',
  referralPaid: 'draft_referral_paid',
  referralAccruedRub: 'draft_referral_accrued_rub',
  referralAvailableRub: 'draft_referral_available_rub',
} as const

/**
 * Транспорт с конвертами Salebot и черновыми переменными.
 * Цифры — раздел 9 ТЗ, те же, что в src/mocks/tariffs.ts.
 * Имена draft_* в проекте Salebot не существуют.
 */

import {
  SALEBOT_GROUP_ID,
  type SalebotRequest,
  type SalebotTransport,
} from '../../lib/salebot.js'

/** Внутренний id карточки мока. Не id Telegram. */
export const MOCK_SALEBOT_CLIENT_ID = 91_001

/** Telegram ID чернового пользователя. Совпадает с src/mocks/user.ts. */
export const MOCK_PLATFORM_ID = '1001'

const draftTariffs = [
  { id: 'm1', months: 1, title: '1 месяц', priceRub: 100, discountPriceRub: 99, priceUsdt: 1.5 },
  { id: 'm3', months: 3, title: '3 месяца', priceRub: 250, discountPriceRub: 249, priceUsdt: 4 },
  { id: 'm6', months: 6, title: '6 месяцев', priceRub: 450, discountPriceRub: 449, priceUsdt: 7 },
  { id: 'm12', months: 12, title: '12 месяцев', priceRub: 800, discountPriceRub: 790, priceUsdt: 12 },
]

const draftVariables: Record<string, string> = {
  [DRAFT_VARIABLE_KEYS.balanceRub]: '500',
  [DRAFT_VARIABLE_KEYS.subscriptionStatus]: 'active',
  [DRAFT_VARIABLE_KEYS.subscriptionEndsAt]: '2026-12-27T00:00:00.000Z',
  [DRAFT_VARIABLE_KEYS.deviceLimit]: '2',
  [DRAFT_VARIABLE_KEYS.devicesConnected]: '0',
  [DRAFT_VARIABLE_KEYS.vpnKey]:
    'vmess://eyJ2IjoiMiIsInBzIjoiU1RSQVVTIiwiYWRkIjoiZXhhbXBsZS5pbnZhbGlkIiwicG9ydCI6IjQ0MyIsImlkIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwiYWlkIjoiMCIsInNjeSI6ImF1dG8iLCJuZXQiOiJ0Y3AiLCJ0eXBlIjoibm9uZSIsInRscyI6InRscyJ9',
  [DRAFT_VARIABLE_KEYS.tariffsJson]: JSON.stringify(draftTariffs),
  [DRAFT_VARIABLE_KEYS.referralLink]: 'https://t.me/Ctrausbot?start=ref_1001',
  [DRAFT_VARIABLE_KEYS.referralInvited]: '4',
  [DRAFT_VARIABLE_KEYS.referralPaid]: '2',
  [DRAFT_VARIABLE_KEYS.referralAccruedRub]: '300',
  [DRAFT_VARIABLE_KEYS.referralAvailableRub]: '150',
}

const draftCard = {
  id: MOCK_SALEBOT_CLIENT_ID,
  tag: null,
  created_at: 1_763_000_000,
  name: 'Алексей',
  platform_id: MOCK_PLATFORM_ID,
  group: SALEBOT_GROUP_ID,
  variables: { ...draftVariables, tg_username: '@alex' },
}

function readBody(request: SalebotRequest): Record<string, unknown> {
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) return {}
  return request.body as Record<string, unknown>
}

export function createMockTransport(): SalebotTransport {
  return {
    async request(action, request) {
      if (action === 'find_client_id_by_platform_id') {
        const body = readBody(request)
        const ids = Array.isArray(body.platform_ids) ? body.platform_ids.map(String) : []
        if (!ids.includes(MOCK_PLATFORM_ID)) return []
        return [draftCard]
      }

      if (action === 'get_variables') {
        const clientId = request.query?.client_id
        if (!clientId) return { status: 'client_id required' }
        if (clientId !== String(MOCK_SALEBOT_CLIENT_ID)) return { status: 'client_not_found' }
        return { ...draftCard.variables }
      }

      if (action === 'tg_callback') {
        const body = readBody(request)
        if (typeof body.message !== 'string' || body.message === '') return { status: 'message required' }
        if (typeof body.user_id !== 'string' || body.user_id === '') return { status: 'user_id required' }
        /**
         * Живое тело tg_callback не снималось: вызов запускает воронку.
         * status=success — локальная заглушка успешного конверта, не ответ Salebot.
         */
        return { status: 'success' }
      }

      return { status: 'fail', message: 'unknown action' }
    },
  }
}

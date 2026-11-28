/**
 * Клиент публичных методов Salebot.
 * Браузер его не импортирует: ключ читается только из process.env.
 * Экраны по-прежнему получают типы этапа 6. Этот модуль пока никто из src/ не вызывает.
 * Этап 16 подставит живой транспорт вместо мока и замапит variables в те типы.
 */

export const SALEBOT_TIMEOUT_MS = 15_000

/** Имя бота из connected_channels. Его же передавать как group_id. */
export const SALEBOT_GROUP_ID = 'Ctrausbot'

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

export class SalebotError extends Error {
  readonly code: string

  constructor(code: string) {
    super(code)
    this.name = 'SalebotError'
    this.code = code
  }
}

/** Карточка из find_client_id_by_platform_id. Лишние поля Salebot сюда не копируются. */
export type SalebotClientCard = {
  id: number
  name: string
  platformId: string
  group: string
  variables: Record<string, string>
}

export type SalebotRequest = {
  method: 'GET' | 'POST'
  query?: Record<string, string>
  body?: unknown
}

export type SalebotTransport = {
  request(action: string, request: SalebotRequest): Promise<unknown>
}

export type TgCallbackInput = {
  userId: string
  groupId: string
  message: string
  params?: Record<string, string>
}

export type SalebotClient = {
  findClientByPlatformId(platformIds: string[], groupId: string): Promise<SalebotClientCard[]>
  getVariables(clientId: number): Promise<Record<string, unknown>>
  tgCallback(input: TgCallbackInput): Promise<unknown>
}

type Env = {
  SALEBOT_API_URL?: string
  SALEBOT_API_KEY?: string
}

function failStatus(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  if (!('status' in body)) return null
  const status = body.status
  if (typeof status !== 'string' || status === 'success') return null
  return status
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SalebotError('upstream')
  }
  return body as Record<string, unknown>
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const record: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') record[key] = item
  }
  return record
}

function asClientCard(value: unknown): SalebotClientCard {
  if (!value || typeof value !== 'object') throw new SalebotError('upstream')
  const card = value as Record<string, unknown>
  if (typeof card.id !== 'number' || typeof card.platform_id !== 'string') {
    throw new SalebotError('upstream')
  }
  return {
    id: card.id,
    name: typeof card.name === 'string' ? card.name : '',
    platformId: card.platform_id,
    group: typeof card.group === 'string' ? card.group : '',
    variables: asStringRecord(card.variables),
  }
}

export function createSalebotClient(transport: SalebotTransport): SalebotClient {
  return {
    async findClientByPlatformId(platformIds, groupId) {
      const body = await transport.request('find_client_id_by_platform_id', {
        method: 'POST',
        body: { platform_ids: platformIds, group_id: groupId },
      })
      const failed = failStatus(body)
      if (failed) throw new SalebotError(failed)
      if (!Array.isArray(body)) throw new SalebotError('upstream')
      return body.map(asClientCard)
    },

    async getVariables(clientId) {
      const body = await transport.request('get_variables', {
        method: 'GET',
        query: { client_id: String(clientId) },
      })
      const failed = failStatus(body)
      if (failed) throw new SalebotError(failed)
      return asRecord(body)
    },

    async tgCallback(input) {
      const body = await transport.request('tg_callback', {
        method: 'POST',
        body: {
          user_id: input.userId,
          group_id: input.groupId,
          message: input.message,
          ...input.params,
        },
      })
      const failed = failStatus(body)
      if (failed) throw new SalebotError(failed)
      return body
    },
  }
}

export function createLiveTransport(env: Env = process.env): SalebotTransport {
  return {
    async request(action, request) {
      const base = env.SALEBOT_API_URL?.replace(/\/$/, '')
      const key = env.SALEBOT_API_KEY
      if (!base || !key) throw new SalebotError('config')

      const url = new URL(`${base}/api/${encodeURIComponent(key)}/${action}`)
      for (const [name, value] of Object.entries(request.query ?? {})) {
        url.searchParams.set(name, value)
      }

      try {
        const response = await fetch(url, {
          method: request.method,
          headers: request.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
          body: request.body !== undefined ? JSON.stringify(request.body) : undefined,
          signal: AbortSignal.timeout(SALEBOT_TIMEOUT_MS),
        })
        const text = await response.text()
        if (!response.ok) throw new SalebotError(`http_${response.status}`)
        if (!text) return null
        try {
          return JSON.parse(text) as unknown
        } catch {
          throw new SalebotError('upstream')
        }
      } catch (error) {
        if (error instanceof SalebotError) throw error
        if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
          throw new SalebotError('timeout')
        }
        throw new SalebotError('network')
      }
    },
  }
}

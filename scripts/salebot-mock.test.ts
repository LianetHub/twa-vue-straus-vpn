import { DRAFT_VARIABLE_KEYS } from './fixtures/salebot.js'
/**
 * Конверт мока Salebot. Сеть и ключ не используются.
 */

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { MOCK_PLATFORM_ID, MOCK_SALEBOT_CLIENT_ID, createMockTransport } from './fixtures/salebot.js'
import {
  SALEBOT_GROUP_ID,
  SalebotError,
  createLiveTransport,
  createSalebotClient,
} from '../lib/salebot.js'

describe('salebot mock transport', () => {
  const client = createSalebotClient(createMockTransport())

  it('находит чернового клиента по Telegram ID и не находит чужой', async () => {
    const found = await client.findClientByPlatformId([MOCK_PLATFORM_ID], SALEBOT_GROUP_ID)
    assert.equal(found.length, 1)
    assert.equal(found[0]?.id, MOCK_SALEBOT_CLIENT_ID)
    assert.equal(found[0]?.group, 'Ctrausbot')
    assert.equal(found[0]?.variables[DRAFT_VARIABLE_KEYS.balanceRub], '500')

    const missing = await client.findClientByPlatformId(['0'], SALEBOT_GROUP_ID)
    assert.deepEqual(missing, [])
  })

  it('отдаёт черновые переменные и отличает отсутствующего клиента', async () => {
    const variables = await client.getVariables(MOCK_SALEBOT_CLIENT_ID)
    assert.equal(variables[DRAFT_VARIABLE_KEYS.deviceLimit], '2')
    assert.equal(typeof variables[DRAFT_VARIABLE_KEYS.tariffsJson], 'string')

    await assert.rejects(
      () => client.getVariables(1),
      (error: unknown) => error instanceof SalebotError && error.code === 'client_not_found',
    )
  })

  it('принимает callback с текстом сценария и отвергает пустой', async () => {
    const ok = await client.tgCallback({
      userId: MOCK_PLATFORM_ID,
      groupId: SALEBOT_GROUP_ID,
      message: 'draft_pay',
    })
    assert.deepEqual(ok, { status: 'success' })

    await assert.rejects(
      () => client.tgCallback({ userId: MOCK_PLATFORM_ID, groupId: SALEBOT_GROUP_ID, message: '' }),
      (error: unknown) => error instanceof SalebotError && error.code === 'message required',
    )
  })
})

describe('salebot live transport', () => {
  it('без ключа и URL не ходит в сеть', async () => {
    const transport = createLiveTransport({})
    await assert.rejects(
      () => transport.request('connected_channels', { method: 'GET' }),
      (error: unknown) => error instanceof SalebotError && error.code === 'config',
    )
  })
})

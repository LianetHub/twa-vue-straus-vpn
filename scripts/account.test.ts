import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, it } from 'node:test'
import profile from '../api/user/profile.js'
import type { NodeRequest, NodeResponse } from '../api/_lib/telegram-auth.js'

const token = 'account-test-token'
const originalFetch = globalThis.fetch
const savedEnv = { ...process.env }
const calls: string[] = []
let cards: unknown = []
let variables: unknown = {}

function authorization(id = 42) {
  const fields = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, first_name: 'Ada' }) })
  const secret = createHmac('sha256', 'WebAppData').update(token).digest()
  const data = [...fields].map(([k, v]) => `${k}=${v}`).sort().join('\n')
  fields.set('hash', createHmac('sha256', secret).update(data).digest('hex'))
  return `tma ${fields}`
}

async function invoke(auth: string | undefined = authorization(), method = 'GET') {
  let status = 200
  let body: any
  const headers: Record<string, unknown> = {}
  const res = {
    status(value: number) { status = value; return res },
    json(value: unknown) { body = value; return res },
    setHeader(key: string, value: unknown) { headers[key.toLowerCase()] = value; return res },
  }
  await profile({ method, url: '/api/user/profile?id=999', headers: { authorization: auth }, body: { id: 999, client_id: 999 } } as NodeRequest, res as unknown as NodeResponse)
  return { status, body, headers }
}

describe('read-only account boundary', () => {
  beforeEach(() => {
    calls.length = 0
    cards = [{ id: 1001, platform_id: '42', name: 'Private CRM name', group: 'Ctrausbot', variables: { secret: 'never expose' } }]
    variables = { vpn_key: 'vmess://test-key', paid: 1, stars: 999, secret: 'never expose' }
    process.env.TELEGRAM_BOT_TOKEN = token
    process.env.SALEBOT_API_URL = 'https://salebot.test'
    process.env.SALEBOT_API_KEY = 'private-test-key'
    delete process.env.SALEBOT_VPN_KEY_FIELD
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input))
      const action = url.pathname.split('/').at(-1)!
      calls.push(action)
      if (action === 'find_client_id_by_platform_id') {
        assert.deepEqual(JSON.parse(String(init?.body)), { platform_ids: ['42'], group_id: 'Ctrausbot' })
        return Response.json(cards)
      }
      assert.equal(action, 'get_variables', 'No callbacks or writes are allowed')
      assert.equal(url.searchParams.get('client_id'), '1001')
      return Response.json(variables)
    }
  })
  afterEach(() => {
    globalThis.fetch = originalFetch
    for (const key of ['TELEGRAM_BOT_TOKEN', 'SALEBOT_API_URL', 'SALEBOT_API_KEY', 'SALEBOT_VPN_KEY_FIELD']) {
      if (savedEnv[key] === undefined) delete process.env[key]
      else process.env[key] = savedEnv[key]
    }
  })
  it('does not guess subscription status or expose stale bonuses or raw fields', async () => {
    const result = await invoke()
    assert.equal(result.status, 200)
    assert.deepEqual(result.body, {
      user: { id: 42, firstName: 'Ada', username: null },
      clientFound: true,
      subscription: { status: 'unknown', endsAt: null, deviceLimit: 2, devicesConnected: null, vpnKey: null, keyState: 'unverified' },
      referrals: { link: 'https://t.me/Ctrausbot?start=ref_1001' },
    })
    assert.equal(result.headers['cache-control'], 'private, no-store')
    assert.deepEqual(calls, ['find_client_id_by_platform_id'])
  })
  it('returns only the verified owner key when its exact field is configured', async () => {
    process.env.SALEBOT_VPN_KEY_FIELD = 'vpn_key'
    const result = await invoke()
    assert.equal(result.status, 200)
    assert.equal(result.body.subscription.vpnKey, 'vmess://test-key')
    assert.equal(result.body.subscription.keyState, 'available')
    assert.equal(result.body.subscription.status, 'unknown')
    assert.equal(JSON.stringify(result.body).includes('never expose'), false)
    assert.deepEqual(calls, ['find_client_id_by_platform_id', 'get_variables'])
  })
  it('rejects another user/channel or ambiguous matches before reading keys', async () => {
    for (const fixture of [
      [{ id: 999, platform_id: '999', group: 'Ctrausbot' }],
      [{ id: 1001, platform_id: '42', group: 'other-bot' }],
      [{ id: 1001, platform_id: '42', group: 'Ctrausbot' }, { id: 1002, platform_id: '42', group: 'Ctrausbot' }],
    ]) {
      cards = fixture
      assert.deepEqual((await invoke()).body, { error: 'upstream' })
    }
    assert.equal(calls.includes('get_variables'), false)
  })
  it('represents a missing client without creating one or inventing a balance', async () => {
    cards = []
    const result = await invoke()
    assert.equal(result.status, 200)
    assert.equal(result.body.clientFound, false)
    assert.equal(result.body.referrals.link, null)
    assert.equal(result.body.subscription.vpnKey, null)
    assert.equal('balanceRub' in result.body.user, false)
    assert.deepEqual(calls, ['find_client_id_by_platform_id'])
  })
  it('does not call upstream for invalid auth or unsupported methods', async () => {
    assert.equal((await invoke('tma invalid')).status, 401)
    assert.equal((await invoke(authorization(), 'POST')).status, 405)
    assert.deepEqual(calls, [])
  })
  it('sanitizes malformed data, upstream failures, and timeouts', async () => {
    for (const body of ['not-json', { status: 'denied', token: 'private-test-key' }]) {
      cards = body
      const result = await invoke()
      assert.equal(result.status, 502)
      assert.deepEqual(result.body, { error: 'upstream' })
    }
    globalThis.fetch = async () => { throw new DOMException('secret URL', 'TimeoutError') }
    const result = await invoke()
    assert.equal(result.status, 502)
    assert.deepEqual(result.body, { error: 'upstream' })
  })
  it('distinguishes missing keys from malformed keys without returning objects', async () => {
    process.env.SALEBOT_VPN_KEY_FIELD = 'vpn_key'
    variables = {}
    assert.equal((await invoke()).body.subscription.keyState, 'missing')
    for (const value of [{ otherUser: 'secret' }, 'https://wrong.example', 123]) {
      variables = { vpn_key: value }
      const result = await invoke()
      assert.equal(result.status, 502)
      assert.deepEqual(result.body, { error: 'upstream' })
    }
  })
})

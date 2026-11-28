/**
 * Offline known-answer fixture. The key is deliberately not a Telegram token.
 * Its fixed digest was computed independently with Python hmac/hashlib.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import authHandler from '../api/telegram/auth.js'
import {
  AUTH_MAX_AGE_SEC,
  verifyInitData,
  type NodeRequest,
  type NodeResponse,
} from '../api/_lib/telegram-auth.js'

const SAMPLE_TOKEN = 'fixture-only-invalid-telegram-token'
const SAMPLE_AUTH_DATE = 1_662_771_648
const SAMPLE_INIT_DATA =
  'query_id=offline-fixture-query' +
  '&user=%7B%22id%22%3A42%2C%22first_name%22%3A%22Ada%20Lovelace%22%2C%22username%22%3A%22ada%22%7D' +
  '&auth_date=1662771648' +
  '&hash=86d0a55add3956911420042cd39d4745d884fa93646d7eb6eac3209a94e0a2db'

const TOKEN = 'test-token-not-a-secret'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

type Handler = (req: NodeRequest, res: NodeResponse) => Promise<void>

function signInitData(
  fields: Record<string, string>,
  token: string,
  skipInCheck: string[] = [],
): string {
  const skip = new Set(['hash', ...skipInCheck])
  const pairs = Object.keys(fields)
    .filter((key) => !skip.has(key))
    .sort()
    .map((key) => `${key}=${fields[key]}`)
  const secretKey = createHmac('sha256', 'WebAppData').update(token).digest()
  const hash = createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex')
  const params = new URLSearchParams()
  for (const key of Object.keys(fields)) params.set(key, fields[key])
  params.set('hash', hash)
  return params.toString()
}

function userJson(id: number, firstName: string, username?: string): string {
  const user: { id: number; first_name: string; username?: string } = {
    id,
    first_name: firstName,
  }
  if (username !== undefined) user.username = username
  return JSON.stringify(user)
}

async function call(
  handler: Handler,
  options: {
    method?: string
    authorization?: string | string[]
    body?: unknown
    extraHeaders?: Record<string, string>
  } = {},
): Promise<{ status: number; body: unknown }> {
  let status = 0
  let body: unknown
  const headers: Record<string, string | string[]> = { ...options.extraHeaders }
  if (options.authorization !== undefined) headers.authorization = options.authorization

  const res = {
    status(code: number) {
      status = code
      return res
    },
    json(payload: unknown) {
      body = payload
      return res
    },
    setHeader() {
      throw new Error('unexpected header')
    },
  }

  await handler(
    { method: options.method ?? 'GET', headers, body: options.body } as NodeRequest,
    res as unknown as NodeResponse,
  )
  return { status, body }
}

function assertUnauthorized(result: { status: number; body: unknown }): void {
  assert.deepEqual(result, { status: 401, body: { error: 'unauthorized' } })
}

describe('telegram initData', { concurrency: 1 }, () => {
  let savedToken: string | undefined

  before(() => {
    savedToken = process.env.TELEGRAM_BOT_TOKEN
  })

  after(() => {
    if (savedToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN
    else process.env.TELEGRAM_BOT_TOKEN = savedToken
  })

  it('accepts the fixed offline fixture within the validity window', () => {
    const user = verifyInitData(SAMPLE_INIT_DATA, SAMPLE_TOKEN, SAMPLE_AUTH_DATE)
    assert.deepEqual(user, {
      id: 42,
      firstName: 'Ada Lovelace',
      username: 'ada',
    })
    assert.ok(verifyInitData(SAMPLE_INIT_DATA, SAMPLE_TOKEN, SAMPLE_AUTH_DATE + AUTH_MAX_AGE_SEC))
    assert.equal(
      verifyInitData(SAMPLE_INIT_DATA, SAMPLE_TOKEN, SAMPLE_AUTH_DATE + AUTH_MAX_AGE_SEC + 1),
      null,
    )
    assert.equal(verifyInitData(SAMPLE_INIT_DATA, 'other-token', SAMPLE_AUTH_DATE), null)
  })

  it('включает signature в data-check-string и не включает hash', () => {
    const now = Math.floor(Date.now() / 1000)
    const fields = {
      auth_date: String(now),
      signature: 'third-party-signature',
      user: userJson(5, 'Ada'),
    }
    assert.deepEqual(verifyInitData(signInitData(fields, TOKEN), TOKEN, now), {
      id: 5,
      firstName: 'Ada',
      username: null,
    })
    assert.equal(verifyInitData(signInitData(fields, TOKEN, ['signature']), TOKEN, now), null)
  })

  it('отклоняет дату из будущего и повторяющиеся параметры даже с верной подписью', () => {
    const now = 1_800_000_000
    assert.equal(verifyInitData(signInitData({ auth_date: String(now + 61), user: userJson(42, 'Ada') }, TOKEN), TOKEN, now), null)
    const pairs = [['auth_date', String(now)], ['user', userJson(42, 'Ada')], ['user', userJson(43, 'Other')]]
    const secret = createHmac('sha256', 'WebAppData').update(TOKEN).digest()
    const hash = createHmac('sha256', secret).update(pairs.map(([k, v]) => `${k}=${v}`).sort().join('\n')).digest('hex')
    const params = new URLSearchParams(pairs)
    params.set('hash', hash)
    assert.equal(verifyInitData(params.toString(), TOKEN, now), null)
  })

  it('отклоняет просроченную подпись, битую строку и повторно принимает свежую', async () => {
    process.env.TELEGRAM_BOT_TOKEN = TOKEN
    const now = Math.floor(Date.now() / 1000)
    const fresh = signInitData(
      {
        auth_date: String(now),
        user: userJson(42, 'Ada Lovelace', 'ada'),
      },
      TOKEN,
    )
    const expired = signInitData(
      {
        auth_date: String(now - AUTH_MAX_AGE_SEC - 1),
        user: userJson(42, 'Ada Lovelace', 'ada'),
      },
      TOKEN,
    )

    assertUnauthorized(await call(authHandler, { authorization: 'tma this-is-not-valid' }))
    assertUnauthorized(await call(authHandler, { authorization: `tma ${expired}` }))
    assertUnauthorized(await call(authHandler))
    assertUnauthorized(await call(authHandler, { authorization: 'Bearer token' }))

    const first = await call(authHandler, { authorization: `tma ${fresh}` })
    const second = await call(authHandler, { method: 'POST', authorization: `TMA ${fresh}` })
    assert.deepEqual(first, {
      status: 200,
      body: { id: 42, firstName: 'Ada Lovelace', username: 'ada' },
    })
    assert.deepEqual(second, first)
  })

  it('игнорирует id из тела и x-telegram-id', async () => {
    process.env.TELEGRAM_BOT_TOKEN = TOKEN
    const now = Math.floor(Date.now() / 1000)
    const fresh = signInitData(
      { auth_date: String(now), user: userJson(42, 'Ada') },
      TOKEN,
    )
    const result = await call(authHandler, {
      method: 'POST',
      authorization: `tma ${fresh}`,
      body: { id: 1, firstName: 'Чужой' },
      extraHeaders: { 'x-telegram-id': '1' },
    })
    assert.deepEqual(result, {
      status: 200,
      body: { id: 42, firstName: 'Ada', username: null },
    })
    assert.equal(JSON.stringify(result.body).includes(TOKEN), false)
  })

  it('одинаково отвечает 401, если нет user или hash не сходится', async () => {
    process.env.TELEGRAM_BOT_TOKEN = TOKEN
    const now = Math.floor(Date.now() / 1000)
    const withoutUser = signInitData({ auth_date: String(now), query_id: 'q' }, TOKEN)
    const brokenUser = signInitData(
      { auth_date: String(now), user: 'not-json' },
      TOKEN,
    )
    const stringId = signInitData(
      { auth_date: String(now), user: JSON.stringify({ id: '42', first_name: 'Ada' }) },
      TOKEN,
    )
    assertUnauthorized(await call(authHandler, { authorization: `tma ${withoutUser}` }))
    assertUnauthorized(await call(authHandler, { authorization: `tma ${brokenUser}` }))
    assertUnauthorized(await call(authHandler, { authorization: `tma ${stringId}` }))
    assertUnauthorized(
      await call(authHandler, { authorization: ['tma a', 'tma b'] }),
    )
  })

  it('без токена отвечает 500, чужой метод — 405', async () => {
    delete process.env.TELEGRAM_BOT_TOKEN
    const now = Math.floor(Date.now() / 1000)
    const fresh = signInitData(
      { auth_date: String(now), user: userJson(42, 'Ada') },
      TOKEN,
    )
    const missing = await call(authHandler, { authorization: `tma ${fresh}` })
    assert.deepEqual(missing, { status: 500, body: { error: 'server' } })

    process.env.TELEGRAM_BOT_TOKEN = TOKEN
    const denied = await call(authHandler, { method: 'PUT', authorization: `tma ${fresh}` })
    assert.deepEqual(denied, { status: 405, body: { error: 'method' } })
  })

  it('скрипт подписи не печатает токен и сходится с проверкой', () => {
    const now = Math.floor(Date.now() / 1000)
    const result = spawnSync(
      process.execPath,
      [
        path.join(root, 'scripts', 'sign-init-data.mjs'),
        '--auth-date',
        String(now),
        '--id',
        '42',
        '--first-name',
        'Ada',
        '--username',
        'ada',
      ],
      {
        env: { ...process.env, TELEGRAM_BOT_TOKEN: TOKEN },
        encoding: 'utf8',
      },
    )
    assert.equal(result.status, 0)
    assert.equal(result.stdout.includes(TOKEN), false)
    assert.equal(result.stderr.includes(TOKEN), false)
    assert.deepEqual(verifyInitData(result.stdout.trim(), TOKEN, now), {
      id: 42,
      firstName: 'Ada',
      username: 'ada',
    })

    const expired = spawnSync(
      process.execPath,
      [
        path.join(root, 'scripts', 'sign-init-data.mjs'),
        '--auth-date',
        String(now - AUTH_MAX_AGE_SEC - 10),
        '--id',
        '42',
        '--first-name',
        'Ada',
      ],
      {
        env: { ...process.env, TELEGRAM_BOT_TOKEN: TOKEN },
        encoding: 'utf8',
      },
    )
    assert.equal(expired.status, 0)
    assert.equal(verifyInitData(expired.stdout.trim(), TOKEN, now), null)
  })
})

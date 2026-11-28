import assert from 'node:assert/strict'
import { once } from 'node:events'
import { it } from 'node:test'
import type { AddressInfo } from 'node:net'
import { createLocalApi } from './local-api.js'

it('serves the real handlers locally and never rewrites unknown APIs to HTML', async () => {
  const previous = process.env.TELEGRAM_BOT_TOKEN
  process.env.TELEGRAM_BOT_TOKEN = 'local-test-only'
  const server = createLocalApi()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    for (const path of ['/api/user/profile', '/api/tariffs']) {
      const response = await fetch(origin + path)
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'unauthorized' })
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    const missing = await fetch(origin + '/api/payments')
    assert.equal(missing.status, 404)
    assert.deepEqual(await missing.json(), { error: 'not_found' })
    const write = await fetch(origin + '/api/user/profile', { method: 'POST', body: '{"id":7}' })
    assert.equal(write.status, 405)
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    if (previous === undefined) delete process.env.TELEGRAM_BOT_TOKEN
    else process.env.TELEGRAM_BOT_TOKEN = previous
  }
})

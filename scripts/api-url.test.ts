import assert from 'node:assert/strict'
import { it } from 'node:test'
import { apiUrl } from '../src/utils/api-url.js'

it('does not send Telegram authorization to another origin or a non-API URL', () => {
  assert.equal(apiUrl('', '/api/user/profile', 'https://app.test'), 'https://app.test/api/user/profile')
  assert.equal(apiUrl('https://app.test', '/api/tariffs', 'https://app.test'), 'https://app.test/api/tariffs')
  for (const base of ['https://other.test', '//other.test', 'javascript:alert(1)']) {
    assert.throws(() => apiUrl(base, '/api/user/profile', 'https://app.test'))
  }
  assert.throws(() => apiUrl('', '//other.test/api/user/profile', 'https://app.test'))
  assert.throws(() => apiUrl('', '/api/../private', 'https://app.test'))
})

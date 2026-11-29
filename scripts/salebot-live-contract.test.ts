import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLiveTransport } from '../lib/salebot.js'

test('Salebot plain ok acknowledges writes but is never accepted as profile data',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=async()=>new Response('ok',{status:200,headers:{'Content-Type':'text/html'}})
 try {
  const t=createLiveTransport({SALEBOT_API_URL:'https://salebot.invalid',SALEBOT_API_KEY:'test-only'})
  assert.deepEqual(await t.request('save_variables',{method:'POST',body:{}}),{status:'success'})
  await assert.rejects(t.request('get_variables',{method:'GET'}),/upstream/)
 } finally {globalThis.fetch=original}
})

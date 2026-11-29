import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as commerce from '../lib/commerce.js'
import type {SalebotClient} from '../lib/salebot.js'

test('only allowlisted commands and fields cross the API boundary',()=>{
 assert.throws(()=>commerce.parseCommand({action:'payment.confirm',args:{}}))
 assert.throws(()=>commerce.parseCommand({action:'order.create',requestId:'a',args:{}}))
 const requestId='b197b79a-2ca2-4a48-b329-34de964189a8'
 for(const action of ['payment.confirm','invoice.claim','invoice.attach','order.expire']){
  assert.throws(()=>commerce.parseCommand({action,requestId,args:{orderId:'a'.repeat(64),paymentId:'forged'}}))
 }
 assert.deepEqual(commerce.parseCommand({action:'order.create',requestId,args:{kind:'subscription',tariffId:'1m',method:'stars',price:1,client_id:99}}),
 {action:'order.create',requestId,args:{kind:'subscription',tariffId:'1m',method:'stars'}})
 assert.throws(()=>commerce.parseCommand({action:'order.create',requestId,args:{kind:'topup',amountStars:0,method:'stars'}}))
})
test('provider links never permit arbitrary destinations',()=>{
 assert.equal(commerce.safeInvoiceUrl('https://t.me/$invoice','stars'),'https://t.me/$invoice')
 assert.equal(commerce.safeInvoiceUrl('https://t.me/CryptoBot?start=abc','usdt'),'https://t.me/CryptoBot?start=abc')
 for(const url of ['javascript:alert(1)','https://t.me.evil.invalid/x','https://t.me/otherbot','https://user:pass@t.me/$x']) {
  assert.throws(()=>commerce.safeInvoiceUrl(url,'stars'))
 }
})
test('bridge refuses mismatched response owner, request or schema',()=>{
 const base={version:1,requestId:'request',clientId:42,result:{error:'unavailable'}}
 assert.deepEqual(commerce.parseBridgeResponse(base,'request',42),{error:'unavailable'})
 for(const value of [{...base,clientId:99},{...base,requestId:'other'},{...base,version:2},null]) {
  assert.throws(()=>commerce.parseBridgeResponse(value,'request',42))
 }
})

test('bridge waits for a delayed calculator reply instead of returning a previous request',async()=>{
 const previous=process.env.SALEBOT_BRIDGE_ENABLED;process.env.SALEBOT_BRIDGE_ENABLED='true'
 let nonce='',reads=0
 const client={saveVariables:async(_id:number,v:Record<string,string>)=>{nonce=JSON.parse(v['client.twa_request']!.slice(3)).nonce},callback:async()=>{},
 getVariables:async()=>({twa_response:'v1:'+JSON.stringify({version:1,requestId:++reads<6?'old-request':nonce,clientId:42,result:{ready:true}})})} as unknown as SalebotClient
 try {assert.deepEqual(await commerce.callBridge(client,42,43,'profile'),{ready:true});assert.equal(reads,6)}
 finally {if(previous===undefined)delete process.env.SALEBOT_BRIDGE_ENABLED;else process.env.SALEBOT_BRIDGE_ENABLED=previous}
})

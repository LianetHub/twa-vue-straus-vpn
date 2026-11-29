import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reconcileCheckout } from '../lib/checkout.js'
import type { SalebotClient } from '../lib/salebot.js'
import type { Order } from '../src/types/commerce.js'

test('checkout attaches one leased invoice and confirms USDT only after provider verification',async()=>{
 const order:Order={id:'a'.repeat(64),kind:'subscription',tariffId:'1m',method:'usdt',currency:'USDT',amount:1.5,status:'pending',createdAt:new Date().toISOString(),invoiceUrl:null,invoiceId:null,giftUrl:null}
 let acquired=true,created=0,status:'active'|'paid'|'expired'='active'
 const commands:{action:string,args:Record<string,unknown>}[]=[]
 const deps={
  callBridge:async(_c:SalebotClient,client:number,tg:number,action:string,args:object={})=>{
   assert.equal(client,7);assert.equal(tg,42);commands.push({action,args:args as Record<string,unknown>})
   if(action==='invoice.claim')return {claimId:acquired?'lease':null}
   return {order:{...order,...args,status:action==='payment.confirm'?'fulfilled':action==='order.expire'?'expired':'pending'}}
  },
  createCryptoInvoice:async()=>{created++;return {invoiceId:'123',invoiceUrl:'https://t.me/CryptoBot?start=invoice'}},
  checkCryptoInvoice:async()=>status==='paid'?{status,paidAt:123}:{status},
  createStarsInvoice:async()=>{throw new Error('Wrong provider')},
  findStarsPayment:async()=>{throw new Error('Wrong provider')},
 }
 const client={} as SalebotClient
 acquired=false
 assert.equal(await reconcileCheckout(client,7,42,order,deps),order);assert.equal(created,0)
 acquired=true
 const attached=await reconcileCheckout(client,7,42,order,deps)
 assert.equal(attached.invoiceId,'123');assert.equal(created,1)
 assert.equal(await reconcileCheckout(client,7,42,attached,deps),attached)
 status='paid'
 assert.equal((await reconcileCheckout(client,7,42,attached,deps)).status,'fulfilled')
 assert.deepEqual(commands.at(-1),{action:'payment.confirm',args:{orderId:order.id,invoiceId:'123',paymentId:'123',provider:'usdt',currency:'USDT',amount:150,paidAt:123}})
 status='expired'
 assert.equal((await reconcileCheckout(client,7,42,attached,deps)).status,'expired')
})

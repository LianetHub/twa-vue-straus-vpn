import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCryptoInvoice, checkCryptoInvoice } from '../lib/crypto-payments.js'
const order={id:'a'.repeat(64),kind:'subscription' as const,tariffId:'1m',method:'usdt' as const,status:'pending' as const,amount:1.5,currency:'USDT' as const,createdAt:'2026-11-29T00:00:00Z',invoiceUrl:null,invoiceId:'123',giftUrl:null}
const invoice={invoice_id:123,asset:'USDT',currency_type:'crypto',amount:'1.50000000',payload:'straus:'+order.id,status:'paid',paid_at:'2026-11-29T00:00:01Z',bot_invoice_url:'https://t.me/CryptoBot?start=fixture'}
test('USDT creates an exact-price invoice and verifies amount, currency, payload and stored invoice ID',async()=>{
 const created=await createCryptoInvoice(order,async(method,body)=>{
  assert.equal(method,'createInvoice');assert.equal(body.amount,'1.50');assert.equal(body.asset,'USDT');return {...invoice,status:'active'}
 })
 assert.equal(created.invoiceId,'123')
 const call=(i:unknown)=>async()=>({items:[i]})
 assert.deepEqual(await checkCryptoInvoice(order,call(invoice)),{status:'paid',paidAt:Date.parse(invoice.paid_at)/1000})
 assert.deepEqual(await checkCryptoInvoice(order,call({...invoice,status:'expired'})),{status:'expired'})
 for(const bad of [{...invoice,invoice_id:124},{...invoice,asset:'TON'},{...invoice,amount:'1.49'},{...invoice,payload:'other'}]){
  await assert.rejects(checkCryptoInvoice(order,call(bad)))
 }
 await assert.rejects(checkCryptoInvoice(order,call({...invoice,paid_at:'invalid'})))
})

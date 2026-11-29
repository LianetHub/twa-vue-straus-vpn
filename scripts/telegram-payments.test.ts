import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStarsInvoice, findStarsPayment } from '../lib/telegram-payments.js'

const order={id:'a'.repeat(64),kind:'subscription' as const,tariffId:'1m',method:'stars' as const,status:'pending' as const,amount:99,currency:'XTR' as const,createdAt:'2026-11-29T00:00:00Z',invoiceUrl:null,giftUrl:null}
test('Stars sends a single-chat invoice to the authenticated payer with nonempty start parameter',async()=>{
 let sent:Record<string,unknown>={}
 const call=async(method:string,body:Record<string,unknown>)=>{assert.equal(method,'sendInvoice');sent=body;return {message_id:1,chat:{id:42}}}
 assert.equal(await createStarsInvoice(order,42,call),'https://t.me/Ctrausbot')
 assert.equal(sent.chat_id,42)
 assert.equal(sent.start_parameter,order.id)
 assert.equal(sent.payload,'straus:'+order.id)
 assert.equal(sent.currency,'XTR')
 assert.deepEqual(sent.prices,[{label:'STRAUS VPN',amount:99}])
 assert.equal(sent.subscription_period,undefined)
})

test('Stars scan confirms beyond 10000 records and still inspects later refunds',async()=>{
 const valid={id:'charge',amount:99,date:1795910401,source:{type:'user',transaction_type:'invoice_payment',user:{id:42},invoice_payload:'straus:'+order.id}}
 const full=Array.from({length:100},(_,i)=>({id:'unrelated'+i,amount:1,date:1795910401}))
 let pages=0
 const result=await findStarsPayment(order,42,async(_method,body)=>{
  pages++
  return {transactions:body.offset===0?[valid,...full.slice(1)]:Number(body.offset)<10000?full:[]}
 })
 assert.equal(result?.id,'charge');assert.equal(pages,101)
 const refunded=await findStarsPayment(order,42,async(_method,body)=>({transactions:body.offset===0?[valid,...full.slice(1)]:Number(body.offset)<10000?full:[{id:'charge',amount:99,recipient:{type:'user'}}]}))
 assert.equal(refunded,null)
})
test('Stars confirmation requires Telegram transaction, correct owner, payload, amount and no refund',async()=>{
 const valid={id:'charge',amount:99,date:1795910401,source:{type:'user',transaction_type:'invoice_payment',user:{id:42},invoice_payload:'straus:'+order.id}}
 const call=(transactions:unknown[])=>async()=>({transactions})
 assert.deepEqual(await findStarsPayment(order,42,call([valid])),{id:'charge',paidAt:valid.date})
 for(const item of [{...valid,amount:98},{...valid,amount:-99},{...valid,nanostar_amount:1},{...valid,source:{...valid.source,user:{id:43}}},{...valid,source:{...valid.source,invoice_payload:'vpn_1m'}}]) {
  assert.equal(await findStarsPayment(order,42,call([item])),null)
 }
 assert.equal(await findStarsPayment(order,42,call([valid,{id:'charge',amount:99,recipient:{type:'user',user:{id:42}}}])),null)
})

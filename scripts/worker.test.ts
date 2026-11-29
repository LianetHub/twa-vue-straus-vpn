import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as telegram from '../lib/telegram-payments.js'

test('background receipt parser retains owner and provider time, handles refunds, rejects fractional Stars',async()=>{
 const parse=(telegram as unknown as Record<string,Function>).parseStarTransactions
 assert.equal(typeof parse,'function','Persistent worker receipt parser is missing')
 const base={id:'p',amount:99,date:123,source:{type:'user',transaction_type:'invoice_payment',user:{id:42},invoice_payload:'straus:'+'a'.repeat(64)}}
 const result=parse!({transactions:[base,{...base,id:'fractional',nanostar_amount:1},{...base,id:'other',source:{...base.source,invoice_payload:'legacy'}},{id:'p',amount:99,recipient:{type:'user'}}]})
 assert.deepEqual(result,{complete:true,receipts:[{id:'p',telegramId:'42',orderId:'a'.repeat(64),amount:99,paidAt:123,refunded:false},{id:'p',refunded:true}]})
 assert.throws(()=>parse!({transactions:new Array(101).fill(base)}))
})

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('background runner releases lease on provider failure and never sends an unclaimed reminder',async()=>{
 const module=await import('../lib/background.js').catch(()=>({})) as {runBackground?:Function}
 assert.equal(typeof module.runBackground,'function','Background runner missing')
 const actions:string[]=[]
 const deps={service:async(action:string)=>{
  actions.push(action)
  if(action==='worker.claim')return {enabled:true,lease:'lease'}
  if(action==='worker.state')return {starsOffset:100,crypto:null,reminder:{clientId:2,telegramId:'43',revision:1,stage:'24h',endsAt:123}}
  if(action==='worker.reminder.claim')return {claimed:false}
  return {}
 },starPage:async()=>({transactions:[]}),crypto:async()=>{},sendReminder:async()=>{throw new Error('Must not send')}}
 await module.runBackground!(deps)
 assert.ok(actions.includes('worker.stars'));assert.ok(actions.includes('worker.reminder.claim'));assert.equal(actions.at(-1),'worker.release')
 actions.length=0
 const failed=await module.runBackground!({...deps,starPage:async()=>{throw new Error('network')}})
 assert.deepEqual(failed.failed,['stars'])
 assert.ok(actions.includes('worker.reminder.claim'),'Stars outage must not stop reminders')
 assert.equal(actions.at(-1),'worker.release')
})

test('background endpoint rejects missing and incorrect secrets before any remote work',async()=>{
 const module=await import('../api/background.js').catch(()=>({})) as {default?:Function}
 assert.equal(typeof module.default,'function','Background endpoint missing')
 const old=process.env.WORKER_SECRET;process.env.WORKER_SECRET='a'.repeat(64)
 try {
  for(const authorization of [undefined,'Bearer wrong','Bearer '+'a'.repeat(63),'tma forged']) {
   let status=0,body:unknown
   const res={setHeader(){},status(code:number){status=code;return this},json(value:unknown){body=value;return this}}
   await module.default!({method:'POST',headers:{authorization}},res)
   assert.equal(status,401);assert.deepEqual(body,{error:'unauthorized'})
  }
 } finally {if(old===undefined)delete process.env.WORKER_SECRET;else process.env.WORKER_SECRET=old}
})

test('legacy invoice queue rotates before verification and reports provider failures independently',async()=>{
 const {runBackground}=await import('../lib/background.js')
 const calls:Array<{action:string,args?:Record<string,unknown>}>=[]
 const deps={service:async(action:string,args?:Record<string,unknown>)=>{
  calls.push({action,args})
  if(action==='worker.claim')return {enabled:true,lease:'lease'}
  if(action==='worker.state')return {starsOffset:0}
  if(action==='worker.legacy.next')return {job:{invoiceId:'123',tariffId:'1m',cutoverAt:100}}
  return {}
 },starPage:async()=>({transactions:[]}),crypto:async()=>{},sendReminder:async()=>1,
 legacyCrypto:async()=>({status:'paid',amount:150,paidAt:200})}
 await runBackground(deps)
 assert.equal(calls.find(c=>c.action==='worker.legacy.result')?.args?.paidAt,200)
 assert.ok(calls.findIndex(c=>c.action==='worker.legacy.touch')<calls.findIndex(c=>c.action==='worker.legacy.result'))
 const result=await runBackground({...deps,legacyCrypto:async()=>{throw Error('offline')}})
 assert.deepEqual('failed' in result?result.failed:[],['legacy_crypto'])
 assert.equal(calls.at(-1)?.action,'worker.release')
})

test('definitive Telegram rejection schedules a retry while an ambiguous timeout does not',async()=>{
 const {sendReminder,runBackground}=await import('../lib/background.js')
 const oldFetch=globalThis.fetch,oldToken=process.env.TELEGRAM_BOT_TOKEN
 const job={clientId:2,telegramId:'43',revision:1,stage:'24h' as const,endsAt:1900000000}
 let rejected:unknown
 try {
 process.env.TELEGRAM_BOT_TOKEN='offline-fixture'
 globalThis.fetch=async()=>new Response(JSON.stringify({ok:false,error_code:429,parameters:{retry_after:120}}),{status:429})
 try {await sendReminder(job)}catch(error){rejected=error}
 assert.equal((rejected as {retryAfter:number}).retryAfter,120)
 } finally {globalThis.fetch=oldFetch;if(oldToken===undefined)delete process.env.TELEGRAM_BOT_TOKEN;else process.env.TELEGRAM_BOT_TOKEN=oldToken}
 const calls:Array<{action:string,args?:Record<string,unknown>}>=[]
 const service=async(action:string,args?:Record<string,unknown>)=>{
 calls.push({action,args});if(action==='worker.claim')return {enabled:true,lease:'lease'}
 if(action==='worker.state')return {starsOffset:0,reminder:job}
 if(action==='worker.reminder.claim')return {claimed:true}
 return {}
 }
 const deps={service,starPage:async()=>({transactions:[]}),crypto:async()=>{},sendReminder:async()=>{throw rejected}}
 await runBackground(deps)
 assert.equal(calls.find(c=>c.action==='worker.reminder.retry')?.args?.retryAfter,120)
 calls.length=0
 await runBackground({...deps,sendReminder:async()=>{throw new Error('timeout')}})
 assert.equal(calls.some(c=>c.action==='worker.reminder.retry'),false)
 calls.length=0
 await runBackground({...deps,sendReminder:async()=>123})
 assert.equal(calls.find(c=>c.action==='worker.reminder.done')?.args?.messageId,123)
})

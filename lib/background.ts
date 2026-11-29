import { readFile } from 'node:fs/promises'
import { record } from './commerce.js'
import { parseStarTransactions } from './telegram-payments.js'
import { SalebotError } from './salebot.js'

type Service = (action:string,args?:Record<string,unknown>)=>Promise<Record<string,unknown>>
export class ReminderNotSentError extends Error {
 readonly retryAfter:number
 constructor(retryAfter:number){super('reminder_not_sent');this.retryAfter=retryAfter}
}
export type Reminder={clientId:number;telegramId:string;revision:number;stage:'24h'|'10h'|'expired';endsAt:number}
export type BackgroundDependencies={
 service:Service
 starPage:(offset:number)=>Promise<unknown>
 crypto:(job:Record<string,unknown>)=>Promise<void>
 legacyCrypto?:(job:Record<string,unknown>)=>Promise<Record<string,unknown>>
 sendReminder:(job:Reminder)=>Promise<number>
}

/** One bounded tick. Its cursor and lease live in Salebot, never in a Vercel instance. */
export async function runBackground(deps:BackgroundDependencies) {
 const claim=await deps.service('worker.claim')
 if(claim.enabled!==true||typeof claim.lease!=='string')return {ran:false}
 const lease=claim.lease
 try {
  const state=await deps.service('worker.state',{lease})
  if(!Number.isSafeInteger(state.starsOffset)||Number(state.starsOffset)<0)throw new SalebotError('upstream')
  const failed:string[]=[]
  let historyComplete=false
  try {
   const page=parseStarTransactions(await deps.starPage(Number(state.starsOffset)))
   await deps.service('worker.stars',{lease,offset:state.starsOffset,nextOffset:page.complete?0:Number(state.starsOffset)+100,...page})
   historyComplete=page.complete
  } catch {failed.push('stars')}
  if(state.crypto){
   const job=record(state.crypto)
   // Rotate failed invoices too, so one provider error cannot starve the queue.
   try {
    await deps.service('worker.touch',{lease,orderId:record(job.order).id})
    await deps.crypto(job)
   } catch {failed.push('crypto')}
  }
  if(deps.legacyCrypto){
   try {
    const legacy=await deps.service('worker.legacy.next',{lease})
    if(legacy.job){
     const job=record(legacy.job)
     await deps.service('worker.legacy.touch',{lease,invoiceId:job.invoiceId})
     const receipt=await deps.legacyCrypto(job)
     await deps.service('worker.legacy.result',{lease,invoiceId:job.invoiceId,...receipt})
    }
   } catch {failed.push('legacy_crypto')}
  }
  if(state.reminder){
   const r=record(state.reminder)
   if(!Number.isSafeInteger(r.clientId)||Number(r.clientId)<=0||!Number.isSafeInteger(r.revision)
    ||typeof r.telegramId!=='string'||!/^\d+$/.test(r.telegramId)
    ||!['24h','10h','expired'].includes(String(r.stage))||!Number.isSafeInteger(r.endsAt))throw new SalebotError('upstream')
   try {
   const claimed=await deps.service('worker.reminder.claim',{lease,...r})
   if(claimed.claimed===true){
    // An ambiguous network failure remains a dispatch for manual inspection;
    // blindly resending could deliver the same reminder twice.
    const messageId=await deps.sendReminder(r as Reminder)
    await deps.service('worker.reminder.done',{lease,...r,messageId})
   }
   } catch(error) {
    failed.push('reminder')
    if(error instanceof ReminderNotSentError)await deps.service('worker.reminder.retry',{lease,...r,retryAfter:error.retryAfter})
   }
  }
  return {ran:true,historyComplete,failed}
 } finally {await deps.service('worker.release',{lease})}
}

/** Three versioned local banners, no remote user-controlled image URLs. */
export async function sendReminder(job:Reminder):Promise<number> {
 const token=process.env.TELEGRAM_BOT_TOKEN
 if(!token)throw new ReminderNotSentError(60)
 let form:FormData
 try {
 const content=JSON.parse(await readFile(new URL('../salebot/reminders.json',import.meta.url),'utf8'))
 const stage=content.stages.find((s:{id:string})=>s.id===job.stage)
 if(!stage)throw new SalebotError('invalid')
 const date=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(job.endsAt*1000))+' МСК'
 const caption=String(stage.text).replaceAll('#{end_date}',date)
 const bytes=await readFile(new URL('../salebot/art/reminder-'+job.stage+'.jpg',import.meta.url))
 form=new FormData()
 form.set('chat_id',job.telegramId);form.set('caption',caption)
 form.set('photo',new Blob([new Uint8Array(bytes)],{type:'image/jpeg'}),'reminder.jpg')
 form.set('reply_markup',JSON.stringify({inline_keyboard:[
  [{text:stage.primaryButton??content.buttons[0].text,url:content.buttons[0].url}],
  [{text:content.buttons[1].text,url:content.buttons[1].url}],
 ]}))
 } catch {throw new ReminderNotSentError(60)}
 try {
  const response=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(12000)})
  const data=record(await response.json())
  if(data.ok===false){
   const parameters=data.parameters&&typeof data.parameters==='object'?data.parameters as Record<string,unknown>:{}
   const delay=Number(parameters.retry_after)
   throw new ReminderNotSentError(Number.isSafeInteger(delay)&&delay>0?Math.min(86400,Math.max(30,delay)):response.status===403?86400:60)
  }
  const id=record(data.result??{}).message_id
  if(!response.ok||data.ok!==true||!Number.isSafeInteger(id)||Number(id)<=0)throw new SalebotError('upstream')
  return Number(id)
 } catch(error) {if(error instanceof ReminderNotSentError)throw error;throw new SalebotError('upstream')}
}

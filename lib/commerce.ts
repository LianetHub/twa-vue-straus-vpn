import { createHash, randomUUID } from 'node:crypto'
import type { SalebotClient } from './salebot.js'
import { SalebotError } from './salebot.js'
import type { CommerceCommand, Order } from '../src/types/commerce.js'

export function record(value: unknown): Record<string, unknown> {
 if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SalebotError('invalid')
 return value as Record<string, unknown>
}
export function parseCommand(value: unknown): CommerceCommand {
 const body=record(value), args=record(body.args)
 const requestId=body.requestId
 if(typeof requestId!=='string'|| !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)) throw new SalebotError('invalid')
 if(body.action==='order.create') {
  if(args.kind==='topup' && args.method==='stars' && typeof args.amountStars==='number' && [100,250,500,1000].includes(args.amountStars))
   return {action:body.action,requestId,args:{kind:'topup',method:'stars',amountStars:args.amountStars}}
  if((args.kind==='subscription'||args.kind==='gift') && ['1m','3m','6m','12m'].includes(String(args.tariffId)) && ['stars','usdt','balance'].includes(String(args.method)))
   return {action:body.action,requestId,args:{kind:args.kind,tariffId:String(args.tariffId),method:String(args.method)}}
 }
 if(body.action==='order.get' && typeof args.orderId==='string' && /^(?:gift:)?[a-f0-9]{64}$/.test(args.orderId))
  return {action:body.action,requestId,args:{orderId:args.orderId}}
 if(body.action==='gift.claim' && typeof args.token==='string' && /^[a-f0-9]{48}$/.test(args.token))
  return {action:body.action,requestId,args:{token:args.token}}
 throw new SalebotError('invalid')
}
export function safeInvoiceUrl(value: unknown, method: string): string | null {
 if(value===null || value===undefined || value==='') return null
 if(typeof value!=='string') throw new SalebotError('upstream')
 const url=new URL(value)
 if(url.protocol!=='https:' || url.username || url.password || url.port || url.hash) throw new SalebotError('upstream')
 const valid=method==='stars' ? url.hostname==='t.me' && (/^\/\$[A-Za-z0-9_-]+$/.test(url.pathname) || (url.pathname==='/Ctrausbot'&&!url.search))
 : method==='usdt' && ((url.hostname==='t.me' && /^\/CryptoBot\/?$/i.test(url.pathname) && !!url.searchParams.get('start')) || (url.hostname==='pay.crypt.bot' && /^\/[A-Za-z0-9_-]+$/.test(url.pathname)))
 if(!valid) throw new SalebotError('upstream')
 return url.href
}
export function parseBridgeResponse(value: unknown, requestId: string, clientId: number): Record<string, unknown> {
 const envelope=record(typeof value==='string'?JSON.parse(value.startsWith('v1:')?value.slice(3):value):value)
 if(envelope.version!==1 || envelope.requestId!==requestId || Number(envelope.clientId)!==clientId) throw new SalebotError('upstream')
 return record(envelope.result)
}
export function parseOrder(value: unknown): Order {
 const o=record(value)
 if(typeof o.id!=='string'||!/^(?:gift:)?[a-f0-9]{64}$/.test(o.id) || !['subscription','gift','topup','redemption'].includes(String(o.kind))
 || !['pending','paid','awaiting_key','fulfilled','cancelled','expired'].includes(String(o.status))
 || !['stars','usdt','balance','gift'].includes(String(o.method)) || !['XTR','USDT'].includes(String(o.currency))
 || typeof o.amount!=='number'||!Number.isFinite(o.amount)||o.amount<0||typeof o.createdAt!=='string'|| !Number.isFinite(Date.parse(o.createdAt))) throw new SalebotError('upstream')
 let giftUrl: string|null=null
 if(o.giftUrl!=null) {
  if(typeof o.giftUrl!=='string'||!/^https:\/\/t\.me\/Ctrausbot\?startapp=gift_[a-f0-9]{48}$/.test(o.giftUrl)) throw new SalebotError('upstream')
  giftUrl=o.giftUrl
 }
 if(o.invoiceId!=null && (typeof o.invoiceId!=='string'||o.invoiceId.length>256))throw new SalebotError('upstream')
 return {id:o.id,kind:o.kind as Order['kind'],tariffId:typeof o.tariffId==='string'?o.tariffId:null,method:o.method as Order['method'],status:o.status as Order['status'],amount:o.amount,currency:o.currency as Order['currency'],createdAt:o.createdAt,invoiceUrl:safeInvoiceUrl(o.invoiceUrl,String(o.method)),invoiceId:typeof o.invoiceId==='string'?o.invoiceId:null,giftUrl}
}
/** No public SQL endpoint: only a dedicated, nonce-gated Salebot calculator. */
export async function callBridge(client: SalebotClient,clientId: number,telegramId: number,action: string,args: object={},id: string=randomUUID()): Promise<Record<string,unknown>> {
 if(process.env.SALEBOT_BRIDGE_ENABLED!=='true') throw new SalebotError('unavailable')
 const nonce=randomUUID().replaceAll('-','')
 const commandId=createHash('sha256').update(`${clientId}:${id}`).digest('hex')
 // Prefix keeps Salebot from automatically converting JSON into a calculator dict.
 await client.saveVariables(clientId,{'client.twa_request':'v1:'+JSON.stringify({version:1,nonce,id:commandId,clientId,telegramId:String(telegramId),action,args,expiresAt:Math.floor(Date.now()/1000)+60})})
 await client.callback(clientId,`twa_v1_${nonce}`)
 const pollDeadline=Date.now()+8000
 for(let attempt=0;attempt<12;attempt++) {
  const variables=await client.getVariables(clientId)
  try { return parseBridgeResponse(variables.twa_response,nonce,clientId) } catch {
   if(attempt===11||Date.now()>=pollDeadline) throw new SalebotError('upstream')
  }
  await new Promise(resolve=>setTimeout(resolve,350))
 }
 throw new SalebotError('upstream')
}

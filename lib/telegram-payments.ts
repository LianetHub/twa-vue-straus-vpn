import type { Order } from '../src/types/commerce.js'
import { record, safeInvoiceUrl } from './commerce.js'
import { SalebotError } from './salebot.js'

export type TelegramCall = (method: string, body: Record<string, unknown>) => Promise<unknown>
export type StarReceipt = {id:string;refunded:true} | {id:string;refunded:false;telegramId:string;orderId:string;amount:number;paidAt:number}

/** Normalizes only authoritative Telegram transactions; no browser fields enter this path. */
export function parseStarTransactions(value:unknown):{complete:boolean;receipts:StarReceipt[]} {
  const page=record(value)
  if(!Array.isArray(page.transactions)||page.transactions.length>100)throw new SalebotError('upstream')
  const receipts:StarReceipt[]=[]
  for(const raw of page.transactions){
    const tx=record(raw)
    if(typeof tx.id!=='string'||!tx.id||tx.id.length>256)continue
    if(tx.recipient || (typeof tx.amount==='number'&&tx.amount<0)){receipts.push({id:tx.id,refunded:true});continue}
    if(!tx.source)continue
    const source=record(tx.source)
    if(source.type!=='user'||source.transaction_type!=='invoice_payment')continue
    const payer=record(source.user)
    if(typeof source.invoice_payload!=='string'||! /^(?:straus:[a-f0-9]{64}|vpn_(?:1m|3m|6m|12m))$/.test(source.invoice_payload)
      ||typeof payer.id!=='number'||!Number.isSafeInteger(payer.id)||payer.id<=0
      ||typeof tx.amount!=='number'||!Number.isSafeInteger(tx.amount)||tx.amount<=0
      ||(tx.nanostar_amount!==undefined&&tx.nanostar_amount!==0)
      ||typeof tx.date!=='number'||!Number.isSafeInteger(tx.date)||tx.date<=0)continue
    receipts.push({id:tx.id,telegramId:String(payer.id),orderId:source.invoice_payload.startsWith('vpn_')?'legacy:'+source.invoice_payload.slice(4):source.invoice_payload.slice(7),amount:tx.amount,paidAt:tx.date,refunded:false})
  }
  return {complete:page.transactions.length<100,receipts}
}
/** Does not change or replace the Salebot webhook. Never logs URL/token/errors. */
export const telegramCall: TelegramCall = async (method, body) => {
  if (!['sendInvoice','getStarTransactions'].includes(method)) throw new SalebotError('invalid')
  const token=process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw new SalebotError('config')
  try {
    const response=await fetch(`https://api.telegram.org/bot${token}/${method}`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      signal:AbortSignal.timeout(12000),redirect:'error',
    })
    const data=record(await response.json())
    if (!response.ok || data.ok!==true) throw new SalebotError('upstream')
    return data.result
  } catch { throw new SalebotError('upstream') }
}

export async function createStarsInvoice(order: Order, telegramId:number, call: TelegramCall = telegramCall): Promise<string> {
  if(order.method!=='stars'||order.currency!=='XTR'||!Number.isSafeInteger(order.amount)||order.amount<=0||!Number.isSafeInteger(telegramId)||telegramId<=0)throw new SalebotError('invalid')
  const label=order.kind==='topup'?'Пополнение баланса':order.kind==='gift'?'Подарочная подписка':'Оплата подписки'
  const message=record(await call('sendInvoice',{
    chat_id:telegramId,start_parameter:order.id,protect_content:true,
    title:'STRAUS VPN',description:`${label}${order.tariffId?' · '+order.tariffId:''}`,
    payload:'straus:'+order.id,provider_token:'',currency:'XTR',prices:[{label:'STRAUS VPN',amount:order.amount}],
  }))
  if(!Number.isSafeInteger(message.message_id)||Number(message.message_id)<=0||record(message.chat).id!==telegramId)throw new SalebotError('upstream')
  return safeInvoiceUrl('https://t.me/Ctrausbot','stars')!
}

/** Reconcile against Telegram itself, never against browser claims or callback text.
 * Time-bounded scan fails closed on timeout; no assumed ordering or lifetime count ceiling.
 * A persistent background receipt worker is required before enabling production payments.
 * Refund reconciliation after fulfilment is a separate operator operation.
 */
export async function findStarsPayment(order: Order, telegramId: number, call: TelegramCall = telegramCall): Promise<{id:string;paidAt:number}|null> {
  const matches: {id:string;paidAt:number}[]=[]
  const refunds=new Set<string>()
  const deadline=Date.now()+20000
  for(let offset=0;;offset+=100){
    if(Date.now()>deadline)throw new SalebotError('upstream')
    const page=record(await call('getStarTransactions',{offset,limit:100}))
    if(!Array.isArray(page.transactions)||page.transactions.length>100)throw new SalebotError('upstream')
    for(const raw of page.transactions){
      const tx=record(raw)
      if(typeof tx.id!=='string'||!tx.id)continue
      if(tx.recipient || (typeof tx.amount==='number'&&tx.amount<0)){refunds.add(tx.id);continue}
      if(!tx.source)continue
      const source=record(tx.source)
      if(source.type!=='user'||source.transaction_type!=='invoice_payment')continue
      const payer=record(source.user)
      if(payer.id===telegramId && source.invoice_payload==='straus:'+order.id
        &&tx.amount===order.amount&&(tx.nanostar_amount===undefined||tx.nanostar_amount===0)
        &&typeof tx.date==='number'&&Number.isSafeInteger(tx.date)&&tx.date>=Date.parse(order.createdAt)/1000&&tx.date<=Date.now()/1000+60){matches.push({id:tx.id,paidAt:tx.date})}
    }
    if(page.transactions.length<100)return matches.find(match=>!refunds.has(match.id))??null
  }
}

import type { Order } from '../src/types/commerce.js'
import { record, safeInvoiceUrl } from './commerce.js'
import { SalebotError } from './salebot.js'

export type CryptoCall = (method: string, body: Record<string, unknown>) => Promise<unknown>
export const cryptoCall: CryptoCall = async (method, body) => {
  if (!['createInvoice', 'getInvoices'].includes(method)) throw new SalebotError('invalid')
  const token = process.env.CRYPTO_PAY_API_TOKEN
  if (!token) throw new SalebotError('config')
  try {
    const response = await fetch(`https://pay.crypt.bot/api/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Crypto-Pay-API-Token': token },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000), redirect: 'error',
    })
    const data = record(await response.json())
    if (!response.ok || data.ok !== true) throw new SalebotError('upstream')
    return data.result
  } catch { throw new SalebotError('upstream') }
}

/** Compare decimal strings in cents, without rounding a provider's amount. */
function cents(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2}0*)?$/.test(value)) throw new SalebotError('upstream')
  const [whole, fraction = ''] = value.split('.')
  const result = Number(whole) * 100 + Number((fraction + '00').slice(0, 2))
  if (!Number.isSafeInteger(result)) throw new SalebotError('upstream')
  return result
}
function validate(order: Order, raw: unknown) {
  const invoice = record(raw)
  if (order.method !== 'usdt' || order.currency !== 'USDT' || order.amount <= 0
    || !Number.isSafeInteger(invoice.invoice_id) || Number(invoice.invoice_id) <= 0
    || invoice.currency_type !== 'crypto' || invoice.asset !== 'USDT'
    || cents(invoice.amount) !== cents(order.amount.toFixed(2))
    || invoice.payload !== 'straus:' + order.id
    || !['active', 'paid', 'expired'].includes(String(invoice.status))) throw new SalebotError('upstream')
  return invoice
}
export async function createCryptoInvoice(order: Order, call: CryptoCall = cryptoCall) {
  if (order.method !== 'usdt' || order.currency !== 'USDT' || !Number.isFinite(order.amount) || order.amount <= 0) throw new SalebotError('invalid')
  const invoice = validate(order, await call('createInvoice', {
    currency_type: 'crypto', asset: 'USDT', amount: order.amount.toFixed(2),
    description: 'STRAUS VPN', payload: 'straus:' + order.id, expires_in: 3600,
    allow_comments: false, allow_anonymous: false,
  }))
  const invoiceUrl = safeInvoiceUrl(invoice.bot_invoice_url, 'usdt')
  if (!invoiceUrl || invoice.status !== 'active') throw new SalebotError('upstream')
  return { invoiceId: String(invoice.invoice_id), invoiceUrl }
}
export type CryptoStatus = {status:'active'|'expired'} | {status:'paid';paidAt:number}
export async function checkCryptoInvoice(order: Order, call: CryptoCall = cryptoCall): Promise<CryptoStatus> {
  if (!order.invoiceId || !/^\d+$/.test(order.invoiceId)) throw new SalebotError('upstream')
  const result = record(await call('getInvoices', { invoice_ids: order.invoiceId }))
  if (!Array.isArray(result.items) || result.items.length !== 1) throw new SalebotError('upstream')
  const invoice = validate(order, result.items[0])
  if (String(invoice.invoice_id) !== order.invoiceId) throw new SalebotError('upstream')
  if(invoice.status==='paid'){
    const paidAt=typeof invoice.paid_at==='string'?Date.parse(invoice.paid_at)/1000:NaN
    if(!Number.isFinite(paidAt)||paidAt<Date.parse(order.createdAt)/1000||paidAt>Date.now()/1000+60)throw new SalebotError('upstream')
    return {status:'paid',paidAt:Math.floor(paidAt)}
  }
  return {status:invoice.status as 'active'|'expired'}
}

/** Old Salebot invoices had no payload. IDs come only from its private queue. */
export async function checkLegacyCryptoInvoice(job:{invoiceId:string;tariffId:string;cutoverAt:number},call:CryptoCall=cryptoCall) {
  const prices:Record<string,number[]>={'1m':[150,250],'3m':[400,650],'6m':[700,1150],'12m':[1200,2000]}
  if(!/^\d{1,20}$/.test(job.invoiceId)||!Number.isSafeInteger(job.cutoverAt)||job.cutoverAt<=0||!prices[job.tariffId])throw new SalebotError('invalid')
  const result=record(await call('getInvoices',{invoice_ids:job.invoiceId}))
  if(!Array.isArray(result.items)||result.items.length!==1)throw new SalebotError('upstream')
  const invoice=record(result.items[0]),amount=cents(invoice.amount)
  if(String(invoice.invoice_id)!==job.invoiceId||invoice.asset!=='USDT'||invoice.currency_type!=='crypto'
    ||!prices[job.tariffId]!.includes(amount)||(invoice.payload!=null&&invoice.payload!=='')
    ||!['active','expired','paid'].includes(String(invoice.status)))throw new SalebotError('upstream')
  if(invoice.status!=='paid')return {status:invoice.status as 'active'|'expired'}
  const paidAt=typeof invoice.paid_at==='string'?Date.parse(invoice.paid_at)/1000:NaN
  if(!Number.isFinite(paidAt)||paidAt<=0||paidAt>Date.now()/1000+60)throw new SalebotError('upstream')
  return paidAt<job.cutoverAt?{status:'historical' as const}:{status:'paid' as const,amount,paidAt:Math.floor(paidAt)}
}

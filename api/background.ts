import { timingSafeEqual } from 'node:crypto'
import type { NodeRequest,NodeResponse } from './_lib/telegram-auth.js'
import { createLiveTransport,createSalebotClient,SalebotError } from '../lib/salebot.js'
import { callBridge,parseOrder,record } from '../lib/commerce.js'
import { telegramCall } from '../lib/telegram-payments.js'
import { reconcileCheckout } from '../lib/checkout.js'
import { checkLegacyCryptoInvoice } from '../lib/crypto-payments.js'
import { runBackground,sendReminder } from '../lib/background.js'

export const maxDuration=120

/** Invoked by a Salebot timer; independent of Telegram's existing webhook. */
export default async function handler(req:NodeRequest,res:NodeResponse):Promise<void> {
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST'){res.setHeader('Allow','POST');res.status(405).json({error:'method'});return}
 const expected=process.env.WORKER_SECRET
 const supplied=typeof req.headers.authorization==='string'?req.headers.authorization.slice(7):''
 if(!expected||expected.length<32||!req.headers.authorization?.startsWith('Bearer ')
  ||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)
  ||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){res.status(401).json({error:'unauthorized'});return}
 try {
  const clientId=Number(process.env.SALEBOT_WORKER_CLIENT_ID),telegramId=Number(process.env.SALEBOT_WORKER_TELEGRAM_ID)
  if(!Number.isSafeInteger(clientId)||clientId<=0||!Number.isSafeInteger(telegramId)||telegramId<=0)throw new SalebotError('config')
  const client=createSalebotClient(createLiveTransport())
  const service=async(action:string,args:object={})=>{
   const result=await callBridge(client,clientId,telegramId,action,args)
   if(result.error)throw new SalebotError('upstream')
   return result
  }
  const result=await runBackground({service,starPage:offset=>telegramCall('getStarTransactions',{offset,limit:100}),sendReminder,
   legacyCrypto:async job=>{
    if(typeof job.invoiceId!=='string'||typeof job.tariffId!=='string'||typeof job.cutoverAt!=='number')throw new SalebotError('upstream')
    return checkLegacyCryptoInvoice({invoiceId:job.invoiceId,tariffId:job.tariffId,cutoverAt:job.cutoverAt})
   },
   crypto:async job=>{
    const id=Number(job.clientId),tg=Number(job.telegramId)
    if(!Number.isSafeInteger(id)||id<=0||!Number.isSafeInteger(tg)||tg<=0)throw new SalebotError('upstream')
    const order=parseOrder(record(job.order))
    if(order.method!=='usdt'||!order.invoiceId||!order.invoiceUrl)throw new SalebotError('upstream')
    await reconcileCheckout(client,id,tg,order)
   },
  })
  res.status(200).json(result)
 } catch {res.status(502).json({error:'upstream'})}
}

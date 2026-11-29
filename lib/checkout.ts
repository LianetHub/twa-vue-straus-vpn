import { callBridge, parseOrder } from './commerce.js'
import type { SalebotClient } from './salebot.js'
import { createStarsInvoice, findStarsPayment } from './telegram-payments.js'
import { createCryptoInvoice, checkCryptoInvoice } from './crypto-payments.js'
import type { Order } from '../src/types/commerce.js'

const providers={callBridge,createStarsInvoice,findStarsPayment,createCryptoInvoice,checkCryptoInvoice}

/** Provider operations stay server-side. Only SQL decides balances and fulfilment. */
export async function reconcileCheckout(client: SalebotClient, clientId: number, telegramId: number, order: Order, deps=providers): Promise<Order> {
  const {callBridge,createStarsInvoice,findStarsPayment,createCryptoInvoice,checkCryptoInvoice}=deps
  if(order.status!=='pending'||!['stars','usdt'].includes(order.method))return order
  if(!order.invoiceUrl){
    const lease=await callBridge(client,clientId,telegramId,'invoice.claim',{orderId:order.id})
    if(typeof lease.claimId!=='string')return order
    const invoice=order.method==='usdt'?await createCryptoInvoice(order)
      :{invoiceUrl:await createStarsInvoice(order,telegramId),invoiceId:'straus:'+order.id}
    const attached=await callBridge(client,clientId,telegramId,'invoice.attach',{
      orderId:order.id,claimId:lease.claimId,...invoice,
    })
    return parseOrder(attached.order)
  }
  if(order.method==='usdt'){
    const receipt=await checkCryptoInvoice(order)
    if(receipt.status==='active')return order
    const result=await callBridge(client,clientId,telegramId,receipt.status==='expired'?'order.expire':'payment.confirm',{
      orderId:order.id,invoiceId:order.invoiceId,paymentId:order.invoiceId,provider:'usdt',currency:'USDT',amount:Math.round(order.amount*100),
      ...(receipt.status==='paid'?{paidAt:receipt.paidAt}:{}),
    })
    return parseOrder(result.order)
  }
  const payment=await findStarsPayment(order,telegramId)
  if(!payment)return order
  const confirmed=await callBridge(client,clientId,telegramId,'payment.confirm',{
    orderId:order.id,paymentId:payment.id,paidAt:payment.paidAt,provider:'stars',currency:'XTR',amount:order.amount,invoiceId:'straus:'+order.id,
  })
  return parseOrder(confirmed.order)
}

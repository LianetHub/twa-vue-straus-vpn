import { requireUser, sendAuthError, type NodeRequest, type NodeResponse } from './_lib/telegram-auth.js'
import { createLiveTransport, createSalebotClient, SALEBOT_GROUP_ID, SalebotError } from '../lib/salebot.js'
import { callBridge, parseCommand, parseOrder } from '../lib/commerce.js'
import { reconcileCheckout } from '../lib/checkout.js'

const publicErrors=new Set(['unavailable','not_found','invalid_order','insufficient_balance','renewal_unavailable','order_in_progress','gift_claimed'])
export default async function handler(req: NodeRequest,res: NodeResponse): Promise<void> {
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST') {res.setHeader('Allow','POST');res.status(405).json({error:'method'});return}
 try {
  const user=await requireUser(req)
  const command=parseCommand(req.body)
  const client=createSalebotClient(createLiveTransport())
  const cards=await client.findClientByPlatformId([String(user.id)],SALEBOT_GROUP_ID)
  if(cards.length===0) {res.status(200).json({error:'start_bot'});return}
  const card=cards[0]!
  if(cards.length!==1 || card.platformId!==String(user.id)||card.group!==SALEBOT_GROUP_ID||!Number.isSafeInteger(card.id)||card.id<=0) throw new SalebotError('upstream')
  const result=await callBridge(client,card.id,user.id,command.action,command.args,command.requestId)
  if(typeof result.error==='string'&&publicErrors.has(result.error)) {res.status(200).json({error:result.error});return}
  const order=await reconcileCheckout(client,card.id,user.id,parseOrder(result.order))
  res.status(200).json({order})
 } catch(error) {
  if(sendAuthError(res,error)) return
  if(error instanceof SalebotError && error.code==='invalid') {res.status(400).json({error:'invalid'});return}
  if(error instanceof SalebotError && error.code==='unavailable') {res.status(200).json({error:'unavailable'});return}
  res.status(502).json({error:'upstream'})
 }
}

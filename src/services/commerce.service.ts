import { request } from '@/services/api'
import type { CommerceResult, OrderInput } from '@/types/commerce'

export function createOrder(args: OrderInput, requestId: string): Promise<CommerceResult> {
 return request('/api/commerce',{body:{action:'order.create',requestId,args}})
}
export function getOrder(orderId: string): Promise<CommerceResult> {
 return request('/api/commerce',{body:{action:'order.get',requestId:crypto.randomUUID(),args:{orderId}}})
}
export function claimGift(token: string, requestId: string): Promise<CommerceResult> {
 return request('/api/commerce',{body:{action:'gift.claim',requestId,args:{token}}})
}
export function commerceMessage(code: string): string {
 const messages: Record<string,string>={
  unavailable:'Оплата временно недоступна. Попробуйте позже.',
  start_bot:'Откройте @Ctrausbot и нажмите «Начать».',
  insufficient_balance:'Недостаточно звёзд на балансе. Пополните его или выберите другой способ оплаты.',
  renewal_unavailable:'Продление вашего ключа пока доступно через поддержку в боте.',
  order_in_progress:'У вас уже есть незавершённый заказ. Откройте его в истории платежей.',
  gift_claimed:'Этот подарок уже активирован другим пользователем.',
  not_found:'Заказ или подарок не найден.',
  invalid_order:'Проверьте выбранный тариф и способ оплаты.',
 }
 return messages[code]??'Не удалось выполнить операцию. Попробуйте ещё раз.'
}

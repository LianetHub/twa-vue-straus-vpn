import { openLink } from '@/services/telegram'

export const BOT_URL = 'https://t.me/Ctrausbot'
let awaitingReturn = false

/** Opening the chat neither selects a tariff nor confirms a payment. */
export function openBot(): void {
  awaitingReturn = true
  openLink(BOT_URL)
}

export function openPayment(url: string): void {
  awaitingReturn = true
  openLink(url)
}

export function consumeBotReturn(): boolean {
  if (!awaitingReturn) return false
  awaitingReturn = false
  return true
}

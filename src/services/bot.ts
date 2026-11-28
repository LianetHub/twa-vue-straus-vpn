import { openLink } from '@/services/telegram'
import { useMocks } from '@/services/account.service'
import { useToast } from '@/composables/useToast'

export const BOT_URL = 'https://t.me/Ctrausbot'
let awaitingReturn = false

/** Opening the chat neither selects a tariff nor confirms a payment. */
export function openBot(): void {
  if (useMocks) {
    useToast().show('Переход в бот будет доступен после подключения сервиса')
    return
  }
  awaitingReturn = true
  openLink(BOT_URL)
}

export function consumeBotReturn(): boolean {
  if (!awaitingReturn) return false
  awaitingReturn = false
  return true
}

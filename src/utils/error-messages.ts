import type { ErrorKind } from '@/types/error'

const messages: Record<ErrorKind, string> = {
  offline: 'Нет соединения',
  network: 'Не удалось выполнить запрос',
  timeout: 'Соединение слишком медленное',
  unauthorized: 'Откройте приложение заново из Telegram',
  client: 'Не удалось выполнить запрос',
  server: 'Сервис временно недоступен',
}

/** Единственный источник текстов ошибок для экранов. */
export function errorMessage(kind: ErrorKind): string {
  return messages[kind]
}

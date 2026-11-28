export interface ConnectionGuideContent {
  id: string
  title: string
  body: string
}

/** General steps from SaleBot key-delivery block 2147252027, not invented app-specific screens. */
export const connectionGuides: ConnectionGuideContent[] = [
  {
    id: 'connect',
    title: 'Как подключить VPN',
    body: '1. Скопируйте свой VPN-ключ из профиля или сообщения бота.\n2. Откройте приложение подключения, указанное в инструкции бота.\n3. Добавьте подключение через «Вставить из буфера обмена».\n4. Включите подключение и разрешите добавление VPN.\n\nЕсли названия кнопок отличаются, откройте инструкцию в боте или обратитесь в поддержку.',
  },
]

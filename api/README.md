Серверные маршруты проверяют подпись и срок Telegram initData; ответы не кешируются.

- GET/POST /api/telegram/auth — проверка входа.
- GET /api/user/profile — собственный профиль, баланс Stars, ключ, срок, рефералы и заказы.
- GET /api/tariffs — каталог 1/3/6/12 месяцев.
- POST /api/commerce — только order.create, order.get, gift.claim с UUID requestId.
- POST /api/background — служебный запуск по Bearer WORKER_SECRET, без Telegram initData.
  Сохраняет курсор Stars, обрабатывает очередь USDT и напоминания. Публичный
  /api/commerce не принимает worker.*, invoice.* и payment.confirm.

Цены и получатель определяются сервером/SQL, входные clientId и price не принимаются.
Служебные команды подтверждения платежа и выставления счёта закрыты для HTTP-клиента.
Вебхук Telegram остаётся в Salebot. lib/checkout.ts запускается при чтении/создании
заказа; фоновая сверка реализована, но требует подключения таймера и отдельной приёмки.
При ошибке Stars обработка USDT и напоминаний продолжается; ответ содержит failed
с именами неудачных этапов, без секретов и данных клиентов.
Флаги SQL блокируют покупки до завершения миграции. Подробнее: salebot/INSTALL.md.

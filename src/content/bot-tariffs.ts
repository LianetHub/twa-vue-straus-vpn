import type { BotTariff } from '../types/account.js'

/** Observed SaleBot invoice prices, not a currency conversion or a payment API. */
export const botTariffs: BotTariff[] = [
  { id: '1m', months: 1, title: '1 месяц', priceStars: 99, priceUsdt: 1.5 },
  { id: '3m', months: 3, title: '3 месяца', priceStars: 249, priceUsdt: 4 },
  { id: '6m', months: 6, title: '6 месяцев', priceStars: 449, priceUsdt: 7 },
  { id: '12m', months: 12, title: '12 месяцев', priceStars: 790, priceUsdt: 12 },
]

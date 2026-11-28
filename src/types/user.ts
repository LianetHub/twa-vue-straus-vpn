/** Целые рубли. Та же единица, что `formatRub`. Копейки не используются. */
export type RubAmount = number

export interface UserProfile {
  /** Идентификатор Telegram. */
  id: number
  firstName: string
  username: string | null
  /** Основной баланс. Бонусы рефералки сюда не входят. */
  balanceRub: RubAmount
}

/** Бонусный счёт рефералки. Не входит в `balanceRub`. */
export interface BonusBalance {
  accruedRub: RubAmount
  availableRub: RubAmount
}

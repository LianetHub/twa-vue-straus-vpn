/** Public read-only contract. Unknown values must never become invented zeros. */
export interface AccountSnapshot {
  user: { id: number; firstName: string; username: string | null }
  clientFound: boolean
  /** Absent until a verified wallet endpoint exists; never assume zero. */
  balanceStars?: number | null
  subscription: {
    status: 'unknown'
    endsAt: null
    deviceLimit: number
    devicesConnected: null
    vpnKey: string | null
    keyState: 'unverified' | 'missing' | 'available'
  }
  referrals: { link: string | null }
}

export interface BotTariff {
  id: string
  months: number
  title: string
  priceStars: number
  priceUsdt: number
}

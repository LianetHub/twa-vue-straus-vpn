import type { TelegramUser } from '../api/_lib/telegram-auth.js'
import type { AccountSnapshot } from '../src/types/account.js'
import { SALEBOT_GROUP_ID, SalebotError, type SalebotClient } from './salebot.js'
import { callBridge, parseOrder, record } from './commerce.js'

/** Authenticated identity, fresh Salebot reads, no inference of expiry from paid=1. */
export async function readAccount(user: TelegramUser, client: SalebotClient, keyField = ''): Promise<AccountSnapshot> {
  const cards = await client.findClientByPlatformId([String(user.id)], SALEBOT_GROUP_ID)
  const snapshot: AccountSnapshot = {
    user,
    clientFound: false,
    subscription: { status: 'unknown', endsAt: null, deviceLimit: 2, devicesConnected: null, vpnKey: null, keyState: 'unverified' },
    referrals: { link: null },
  }
  if (cards.length === 0) return snapshot
  const card = cards[0]!
  if (cards.length !== 1 || card.platformId !== String(user.id) || card.group !== SALEBOT_GROUP_ID || !Number.isSafeInteger(card.id) || card.id <= 0) {
    throw new SalebotError('upstream')
  }
  snapshot.clientFound = true
  snapshot.referrals.link = `https://t.me/Ctrausbot?start=ref_${card.id}`
  if (process.env.SALEBOT_BRIDGE_ENABLED === 'true') {
    const result = await callBridge(client, card.id, user.id, 'profile')
    const profile = record(result.profile)
    const sub = record(profile.subscription)
    const refs = record(profile.referrals)
    const caps = record(profile.capabilities)
    const integer = (value: unknown): number => {
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new SalebotError('upstream')
      return value
    }
    snapshot.balanceStars = profile.balanceStars === null ? null : integer(profile.balanceStars)
    if (!['unknown', 'trial', 'active', 'expired', 'inactive'].includes(String(sub.status))) throw new SalebotError('upstream')
    if (sub.endsAt !== null && (typeof sub.endsAt !== 'string' || !Number.isFinite(Date.parse(sub.endsAt)))) throw new SalebotError('upstream')
    if (['trial','active','expired'].includes(String(sub.status)) && sub.endsAt === null) throw new SalebotError('upstream')
    if (sub.vpnKey !== null && (typeof sub.vpnKey !== 'string' || !/^vmess:\/\/\S+$/.test(sub.vpnKey) || sub.vpnKey.length > 65_536)) throw new SalebotError('upstream')
    snapshot.subscription = { ...snapshot.subscription, status: sub.status as AccountSnapshot['subscription']['status'], endsAt: sub.endsAt as string | null, vpnKey: sub.vpnKey as string | null, keyState: sub.vpnKey ? 'available' : 'missing' }
    snapshot.referrals = { ...snapshot.referrals,
      ...(refs.invited != null ? {invited: integer(refs.invited)} : {}),
      ...(refs.paid != null ? {paid: integer(refs.paid)} : {}),
      ...(refs.accruedStars != null ? {accruedStars: integer(refs.accruedStars)} : {}),
    }
    snapshot.capabilities = { commerce: caps.commerce === true || caps.commerce === 1, usdt: caps.usdt === true || caps.usdt === 1, renewal: caps.renewal === true || caps.renewal === 1 }
    if (!Array.isArray(profile.orders) || profile.orders.length > 20) throw new SalebotError('upstream')
    snapshot.orders = profile.orders.map(parseOrder)
    return snapshot
  }
  // Enable only after the owner has verified this exact top-level JSON field.
  if (!keyField) return snapshot
  const variables = await client.getVariables(card.id)
  const key = Object.hasOwn(variables, keyField) ? variables[keyField] : undefined
  if (key === undefined || key === null || key === '') {
    snapshot.subscription.keyState = 'missing'
    return snapshot
  }
  if (typeof key !== 'string' || !/^vmess:\/\/\S+$/.test(key.trim()) || key.length > 65_536) {
    throw new SalebotError('upstream')
  }
  snapshot.subscription.vpnKey = key.trim()
  snapshot.subscription.keyState = 'available'
  return snapshot
}

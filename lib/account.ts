import type { TelegramUser } from '../api/_lib/telegram-auth.js'
import type { AccountSnapshot } from '../src/types/account.js'
import { SALEBOT_GROUP_ID, SalebotError, type SalebotClient } from './salebot.js'

/** No callbacks, no stale bonus snapshots, no inference of expiry from paid=1. */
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

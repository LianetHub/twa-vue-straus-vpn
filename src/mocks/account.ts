import type { AccountSnapshot, BotTariff } from '@/types/account'
import { botTariffs } from '@/content/bot-tariffs'

const pause = () => new Promise<void>(resolve => window.setTimeout(resolve, 550))
// Reserved .invalid host and zero UUID: this cannot be a working VPN credential.
const reviewKey = 'vmess://' + btoa(JSON.stringify({ v: '2', ps: 'STRAUS VPN', add: 'preview.invalid', port: '443', id: '00000000-0000-4000-8000-000000000000', aid: '0', net: 'ws', type: 'none', host: 'preview.invalid', path: '/', tls: 'tls' }))

/** Explicit local layout fixtures, never a fallback for failed real requests. */
export async function getMockAccount(): Promise<AccountSnapshot> {
  await pause()
  return {
    user: { id: 42, firstName: '', username: null },
    clientFound: true,
    balanceStars: 100,
    subscription: { status: 'unknown', endsAt: null, deviceLimit: 2, devicesConnected: null, vpnKey: reviewKey, keyState: 'available' },
    referrals: { link: 'https://t.me/Ctrausbot?start=ref_visual_preview' },
  }
}

export async function getMockBotTariffs(): Promise<BotTariff[]> {
  await pause()
  return botTariffs.map(tariff => ({ ...tariff }))
}

import { requireUser, sendAuthError, type NodeRequest, type NodeResponse } from './_lib/telegram-auth.js'
import { botTariffs } from '../src/content/bot-tariffs.js'

/** Prices observed in SaleBot invoice calculators on 2026-11-28. No purchase API. */

export default async function handler(req: NodeRequest, res: NodeResponse): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') { res.status(405).json({ error: 'method' }); return }
  try {
    await requireUser(req)
    res.status(200).json(botTariffs)
  } catch (error) {
    if (!sendAuthError(res, error)) res.status(500).json({ error: 'server' })
  }
}

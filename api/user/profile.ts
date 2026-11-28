/**
 * Формат обработчика: Node.js request/response (default export).
 * Не Web Handler (`export function GET`). Этапы 16–17 копируют этот стиль.
 * Хелперы Vercel: `res.status()` и `res.json()`.
 * Единый снимок аккаунта. Только чтение SaleBot, без callbacks.
 */

import {
  requireUser,
  sendAuthError,
  type NodeRequest,
  type NodeResponse,
} from '../_lib/telegram-auth.js'
import { readAccount } from '../../lib/account.js'
import { createLiveTransport, createSalebotClient } from '../../lib/salebot.js'

export default async function handler(req: NodeRequest, res: NodeResponse): Promise<void> {
  const method = (req.method ?? '').toUpperCase()
  res.setHeader('Cache-Control', 'private, no-store')
  if (method !== 'GET') {
    res.status(405).json({ error: 'method' })
    return
  }

  try {
    const user = await requireUser(req)
    const account = await readAccount(user, createSalebotClient(createLiveTransport()), process.env.SALEBOT_VPN_KEY_FIELD?.trim())
    res.status(200).json(account)
  } catch (error) {
    if (sendAuthError(res, error)) return
    res.status(502).json({ error: 'upstream' })
  }
}

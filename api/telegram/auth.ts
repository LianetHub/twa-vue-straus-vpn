/**
 * Формат обработчика: Node.js request/response (default export).
 * Не Web Handler (`export function GET`). Этапы 16–17 копируют этот стиль.
 * Хелперы Vercel: `res.status()` и `res.json()`.
 * Сессия для клиента. Остальные роуты сюда по HTTP не ходят: они вызывают requireUser.
 */

import {
  requireUser,
  sendAuthError,
  type NodeRequest,
  type NodeResponse,
} from '../_lib/telegram-auth.js'

export default async function handler(req: NodeRequest, res: NodeResponse): Promise<void> {
  const method = (req.method ?? '').toUpperCase()
  if (method !== 'GET' && method !== 'POST') {
    res.status(405).json({ error: 'method' })
    return
  }

  try {
    const user = await requireUser(req)
    res.status(200).json({
      id: user.id,
      firstName: user.firstName,
      username: user.username,
    })
  } catch (error) {
    if (sendAuthError(res, error)) return
    res.status(500).json({ error: 'server' })
  }
}

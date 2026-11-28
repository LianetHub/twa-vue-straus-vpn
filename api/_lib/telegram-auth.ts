/**
 * Проверка initData. Каталог `_lib` не становится роутом Vercel.
 * Токен читается из process.env.TELEGRAM_BOT_TOKEN и нигде не логируется.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * Секунды. Telegram не задаёт число, только просит отклонять устаревший auth_date.
 * Пример авторизации в актуальной документации Mini Apps — 1 час.
 * Дефолт библиотеки @tma.js/init-data (сутки) — более мягкий, не лимит Telegram.
 */
export const AUTH_MAX_AGE_SEC = 60 * 60

export type TelegramUser = {
  id: number
  firstName: string
  username: string | null
}

/** Запрос Node.js-функции Vercel: IncomingMessage плюс разобранное тело. */
export type NodeRequest = IncomingMessage & { body?: unknown }

/** Ответ Node.js-функции Vercel с хелперами status и json. */
export type NodeResponse = ServerResponse & {
  status(code: number): NodeResponse
  json(body: unknown): NodeResponse
}

const UNAUTHORIZED_BODY = { error: 'unauthorized' } as const
const SERVER_BODY = { error: 'server' } as const

/** Подпись, срок или разбор initData не прошли. Наружу причина не отдаётся. */
export class AuthRejected extends Error {
  readonly status = 401 as const

  constructor() {
    super('unauthorized')
    this.name = 'AuthRejected'
  }
}

/** Нет TELEGRAM_BOT_TOKEN. Это не неверная подпись. */
export class AuthUnavailable extends Error {
  readonly status = 500 as const

  constructor() {
    super('server')
    this.name = 'AuthUnavailable'
  }
}

export function sendAuthError(res: NodeResponse, error: unknown): boolean {
  if (error instanceof AuthRejected) {
    res.status(401).json(UNAUTHORIZED_BODY)
    return true
  }
  if (error instanceof AuthUnavailable) {
    res.status(500).json(SERVER_BODY)
    return true
  }
  return false
}

function readInitData(req: NodeRequest): string | null {
  const header = req.headers.authorization
  if (typeof header !== 'string') return null
  const match = /^tma\s+(.+)$/i.exec(header.trim())
  if (!match) return null
  const value = match[1].trim()
  if (!value) return null
  return value
}

function safeEqualHex(a: string, b: string): boolean {
  const leftHex = a.toLowerCase()
  const rightHex = b.toLowerCase()
  if (!/^[0-9a-f]+$/.test(leftHex) || !/^[0-9a-f]+$/.test(rightHex)) return false
  if (leftHex.length !== rightHex.length || leftHex.length === 0 || leftHex.length % 2 !== 0) {
    return false
  }
  const left = Buffer.from(leftHex, 'hex')
  const right = Buffer.from(rightHex, 'hex')
  if (left.length !== right.length || left.length === 0) return false
  return timingSafeEqual(left, right)
}

function readUser(raw: string | null): TelegramUser | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null

  const record = parsed as { id?: unknown; first_name?: unknown; username?: unknown }
  if (typeof record.id !== 'number' || !Number.isSafeInteger(record.id)) return null
  if (typeof record.first_name !== 'string' || record.first_name.length === 0) return null
  if (record.username !== undefined && record.username !== null && typeof record.username !== 'string') {
    return null
  }

  return {
    id: record.id,
    firstName: record.first_name,
    username: typeof record.username === 'string' ? record.username : null,
  }
}

/**
 * Проверяет подпись и срок. `nowSec` нужен тестам: у опубликованного вектора
 * Telegram auth_date в 2022 году. Отказ любой проверки — null, без причины.
 */
export function verifyInitData(
  initData: string,
  botToken: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): TelegramUser | null {
  if (!initData || !botToken) return null

  const params = new URLSearchParams(initData)
  const names = [...params.keys()]
  if (new Set(names).size !== names.length) return null
  const hash = params.get('hash')
  if (!hash) return null

  const pairs: string[] = []
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue
    pairs.push(`${key}=${value}`)
  }
  pairs.sort()

  // Ключ — строка WebAppData, сообщение — токен. В псевдокоде Telegram
  // аргументы стоят как в PHP: HMAC(data, key).
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const calculated = createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex')
  if (!safeEqualHex(calculated, hash)) return null

  const authDateRaw = params.get('auth_date')
  if (!authDateRaw || !/^[0-9]+$/.test(authDateRaw)) return null
  const authDate = Number(authDateRaw)
  if (!Number.isSafeInteger(authDate)) return null
  if (nowSec - authDate > AUTH_MAX_AGE_SEC || authDate > nowSec + 60) return null

  return readUser(params.get('user'))
}

/** Первая проверка будущих роутов. Id берётся только из подписанного initData. */
export async function requireUser(req: NodeRequest): Promise<TelegramUser> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw new AuthUnavailable()
  const raw = readInitData(req)
  const user = raw ? verifyInitData(raw, token) : null
  if (!user) throw new AuthRejected()
  return user
}

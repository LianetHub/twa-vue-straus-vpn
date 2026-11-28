#!/usr/bin/env node
/**
 * Собирает initData тем же HMAC, что api/_lib/telegram-auth.ts.
 * Токен только из TELEGRAM_BOT_TOKEN. В stdout уходит строка initData, не токен.
 *
 * TELEGRAM_BOT_TOKEN=... node scripts/sign-init-data.mjs --auth-date 100000 --id 42 --first-name Ada
 */

import { createHmac } from 'node:crypto'

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  process.stderr.write('TELEGRAM_BOT_TOKEN is not set\n')
  process.exit(1)
}

function arg(flag) {
  const index = process.argv.indexOf(flag)
  if (index === -1) return undefined
  const value = process.argv[index + 1]
  if (!value || value.startsWith('--')) return undefined
  return value
}

const authDate = arg('--auth-date') ?? String(Math.floor(Date.now() / 1000))
if (!/^[0-9]+$/.test(authDate)) {
  process.stderr.write('auth-date must be a unix timestamp\n')
  process.exit(1)
}

const idRaw = arg('--id') ?? '1'
if (!/^[0-9]+$/.test(idRaw)) {
  process.stderr.write('id must be an integer\n')
  process.exit(1)
}

const firstName = arg('--first-name') ?? 'Test'
const username = arg('--username')
const user = { id: Number(idRaw), first_name: firstName }
if (username) user.username = username

const fields = {
  auth_date: authDate,
  user: JSON.stringify(user),
}

const pairs = Object.entries(fields)
  .map(([key, value]) => `${key}=${value}`)
  .sort()
const secretKey = createHmac('sha256', 'WebAppData').update(token).digest()
const hash = createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex')

const params = new URLSearchParams(fields)
params.set('hash', hash)
process.stdout.write(`${params.toString()}\n`)

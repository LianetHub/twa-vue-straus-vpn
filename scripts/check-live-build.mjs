import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)])
}
const source = files('dist').filter(file => /\.(js|html|css)$/.test(file)).map(file => readFileSync(file, 'utf8')).join('\n')
// Check visible labels as well as fixture markers and server-only values.
for (const marker of ['Демонстрационные данные', 'Тестовый пользователь', 'Проверка интерфейса', 'getMockAccount', 'getMockBotTariffs', 'ref_1001', 'ref_visual_preview', 'preview.invalid', 'SALEBOT_API_KEY', 'TELEGRAM_BOT_TOKEN', 'CRYPTO_PAY_API_TOKEN', 'WORKER_SECRET']) {
  assert.equal(source.includes(marker), false, `Unexpected demo/server marker in build: ${marker}`)
}
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = /^(?:SALEBOT_API_KEY|TELEGRAM_BOT_TOKEN|CRYPTO_PAY_API_TOKEN|WORKER_SECRET)\s*=\s*(.*?)\s*$/.exec(line)
    const secret = match?.[1]?.replace(/^['"]|['"]$/g, '')
    if (secret && secret.length > 8) assert.equal(source.includes(secret), false, 'Server secret found in build')
  }
}
console.log('Live build: no demo fixtures or server secrets detected')

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import assert from 'node:assert/strict'

const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)])
const paths = files('dist-review')
const source = paths.filter(file => /\.(js|html|css)$/.test(file)).map(file => readFileSync(file, 'utf8')).join('\n')
assert.equal(JSON.parse(readFileSync('dist-review/review-manifest.json', 'utf8')).purpose, 'visual-review-only')
assert(source.includes('ref_visual_preview') && source.includes('preview.invalid'), 'Missing isolated review fixtures')
assert(!existsSync('dist-review/api'), 'Review must contain no backend')
assert(!paths.some(file => basename(file).startsWith('.env') || file.endsWith('.map')), 'Unexpected private/source file')
for (const marker of ['SALEBOT_API_KEY', 'TELEGRAM_BOT_TOKEN', 'Демонстрационные данные', 'Тестовый пользователь']) {
  assert(!source.includes(marker), `Unexpected review marker: ${marker}`)
}
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const secret = /^(?:SALEBOT_API_KEY|TELEGRAM_BOT_TOKEN)\s*=\s*(.*?)\s*$/.exec(line)?.[1]?.replace(/^['"]|['"]$/g, '')
    if (secret && secret.length > 8) assert(!source.includes(secret), 'Server secret found in review build')
  }
}
console.log('Review build: static fixtures present; no backend, server secrets or demo labels')

import { once } from 'node:events'
import { createServer, loadEnv } from 'vite'
import { createLocalApi } from './local-api.js'

const env = loadEnv('development', process.cwd(), '')
for (const name of ['SALEBOT_API_KEY', 'SALEBOT_API_URL', 'SALEBOT_VPN_KEY_FIELD', 'TELEGRAM_BOT_TOKEN']) {
  if (process.env[name] === undefined && env[name] !== undefined) process.env[name] = env[name]
}
// Explicit mode wins over stale VITE_USE_MOCKS=true in a developer's .env.
process.env.VITE_USE_MOCKS = process.argv.includes('--mock') ? 'true' : 'false'
process.env.VITE_API_BASE_URL = ''
const api = createLocalApi()
api.listen(3001, '127.0.0.1')
await once(api, 'listening')
const vite = await createServer({ server: { host: '127.0.0.1', port: 5173, strictPort: true } })
try {
  await vite.listen()
  vite.printUrls()
  console.log(process.env.VITE_USE_MOCKS === 'true' ? 'Explicit mock mode' : 'Live read-only mode; Telegram authorization required')
} catch (error) {
  api.close()
  throw error
}
async function stop() {
  await vite.close()
  api.closeAllConnections()
  api.close()
}
process.once('SIGINT', () => { void stop() })
process.once('SIGTERM', () => { void stop() })

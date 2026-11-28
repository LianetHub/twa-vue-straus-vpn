import { spawnSync } from 'node:child_process'
const env = { ...process.env, VITE_USE_MOCKS: 'false', VITE_API_BASE_URL: '' }
for (const [script, args] of [
  ['scripts/check-functions-build.mjs', []],
  ['node_modules/vue-tsc/bin/vue-tsc.js', ['-b']],
  ['node_modules/vite/bin/vite.js', ['build']],
  ['scripts/check-live-build.mjs', []],
]) {
  const result = spawnSync(process.execPath, [script, ...args], { env, stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

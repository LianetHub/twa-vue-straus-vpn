import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { it } from 'node:test'

it('the local TS resolver does not rewrite extensionless imports inside Vite dependencies', () => {
  const result = spawnSync(process.execPath, ['--import', './scripts/register-ts.mjs', '--input-type=module', '-e', "import { createServer } from 'vite'; if (typeof createServer !== 'function') process.exit(2)"], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
})

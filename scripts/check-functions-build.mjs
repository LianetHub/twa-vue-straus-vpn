import ts from 'typescript'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

// Vercel compiles functions using tsconfig.json, not its project references.
// Check that configuration and execute emitted ESM without our local TS hooks.
const root = process.cwd()
const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile)
if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'))
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
const cache = resolve(root, 'node_modules/.tmp')
mkdirSync(cache, { recursive: true })
const output = mkdtempSync(join(cache, 'functions-'))
const entries = ['api/telegram/auth.ts', 'api/user/profile.ts', 'api/tariffs.ts', 'api/commerce.ts', 'api/background.ts']
try {
  const options = {
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    ...parsed.options,
    rootDir: root, outDir: output, noEmit: false, noEmitOnError: true,
    incremental: false, composite: false, declaration: false,
  }
  const program = ts.createProgram(entries.map(file => join(root, file)), options)
  const diagnostics = [...parsed.errors, ...ts.getPreEmitDiagnostics(program)]
  if (diagnostics.length) {
    console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCurrentDirectory: () => root, getCanonicalFileName: file => file, getNewLine: () => '\n',
    }))
    process.exitCode = 1
  } else {
    const emitted = program.emit()
    if (emitted.emitSkipped) throw new Error('Function compilation skipped output')
    const urls = entries.map(file => pathToFileURL(join(output, file.replace(/\.ts$/, '.js'))).href)
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict';
      for (const url of ${JSON.stringify(urls)}) {
        const { default: handler } = await import(url);
        let status, body;
        const response = { status(code) { status = code; return this; }, json(value) { body = value; return this; }, setHeader() {} };
        await handler({ method: (url.includes('/commerce.') || url.includes('/background.')) ? 'POST' : 'GET', headers: {} }, response);
        assert.equal(status, 401);
        assert.deepEqual(body, { error: 'unauthorized' });
      }
    `], { encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '', TELEGRAM_BOT_TOKEN: 'offline-functions-fixture' } })
    if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Emitted ESM failed')
    console.log('Functions: root TypeScript configuration and 5 emitted ESM handlers passed')
  }
} finally {
  if (!resolve(output).startsWith(cache + sep)) throw new Error('Invalid compiler cache path')
  rmSync(output, { recursive: true, force: true })
}

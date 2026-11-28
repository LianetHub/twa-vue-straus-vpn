/** Резолвит импорты без расширения в .ts, чтобы node:test запускал обработчики Vercel. */

import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Never alter CommonJS/package resolution (e.g. picomatch's ./lib/picomatch).
    const localTs = context.parentURL?.endsWith('.ts') && !context.parentURL.includes('/node_modules/')
    const relative = specifier.startsWith('./') || specifier.startsWith('../')
    const hasExtension = /\.[cm]?[jt]sx?$|\.json$/.test(specifier)
    if (!localTs || !relative || hasExtension) return nextResolve(specifier, context)
    return nextResolve(`${specifier}.ts`, context)
  },
})

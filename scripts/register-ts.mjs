/** Резолвит импорты без расширения в .ts, чтобы node:test запускал обработчики Vercel. */

import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Never alter CommonJS/package resolution (e.g. picomatch's ./lib/picomatch).
    const localTs = context.parentURL?.endsWith('.ts') && !context.parentURL.includes('/node_modules/')
    const relative = specifier.startsWith('./') || specifier.startsWith('../')
    // Production imports target emitted .js; strip-types runs the .ts sources.
    if (localTs && relative && specifier.endsWith('.js')) {
      const source = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL)
      if (!existsSync(new URL(specifier, context.parentURL)) && existsSync(source)) {
        return nextResolve(source.href, context)
      }
    }
    const hasExtension = /\.[cm]?[jt]sx?$|\.json$/.test(specifier)
    if (!localTs || !relative || hasExtension) return nextResolve(specifier, context)
    return nextResolve(`${specifier}.ts`, context)
  },
})

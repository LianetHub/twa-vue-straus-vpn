import { defineConfig } from 'vite'
import baseConfig from './vite.config.ts'

// An explicit, separate artifact. Normal build can never enable this via .env.
export default defineConfig({
  ...baseConfig,
  define: { ...baseConfig.define, __VISUAL_PREVIEW__: 'true' },
  server: { host: '127.0.0.1' },
  build: { outDir: 'dist-review', emptyOutDir: true },
})

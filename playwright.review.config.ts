import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/review',
  outputDir: './_local/test-results/review',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5189', channel: 'chrome', headless: true, screenshot: 'only-on-failure' },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --config vite.review.config.ts --host 127.0.0.1 --port 5189 --strictPort',
    url: 'http://127.0.0.1:5189',
    reuseExistingServer: false,
  },
})

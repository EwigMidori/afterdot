import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4179'

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: './test-results',
  timeout: 25_000,
  webServer: {
    command: 'npm run preview -- --port 4179 --strictPort',
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    url: baseURL,
    reuseExistingServer: false,
  },
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.SLREADER_CHROMIUM },
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1100, height: 780 } } },
    {
      name: 'phone',
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
})

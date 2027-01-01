import { defineConfig } from '@playwright/test'
const production = process.env.VERIFY_PWA === '1'
const baseURL = 'http://127.0.0.1:' + (production ? 4173 : 5173)
export default defineConfig({
  testDir: './e2e',
  testMatch: production ? '**/private.spec.ts' : ['**/layout.spec.ts', '**/journey.spec.ts'],
  use: { baseURL, channel: 'chrome' },
  webServer: {
    command: production
      ? 'npm run preview -- --host 127.0.0.1 --strictPort'
      : 'npm run dev -- --host 127.0.0.1',
    url: baseURL,
    reuseExistingServer: !production,
  },
})

import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'avoa-shell',
      apply: 'build',
      writeBundle(options) {
        if (!options.dir) return
        const out = options.dir
        const shell = readdirSync(join(out, 'assets'))
          .filter((x) => /\.(js|css|woff2)$/.test(x))
          .map((x) => '/assets/' + x)
        const worker = readFileSync('public/sw.js', 'utf8')
        writeFileSync(
          join(out, 'sw.js'),
          worker.replace('/* build-assets */', JSON.stringify(shell).slice(1, -1)),
        )
        const env = loadEnv(mode, process.cwd(), 'VITE_')
        const origins = ['VITE_NEON_AUTH_URL', 'VITE_NEON_DATA_API_URL', 'VITE_NEON_FUNCTIONS_URL']
          .filter((name) => env[name])
          .map((name) => {
            const url = new URL(env[name])
            if (url.protocol !== 'https:' || url.username || url.password)
              throw new Error('Endpoint não público ou sem HTTPS em ' + name)
            return url.origin
          })
        if (origins.length) {
          const headers = readFileSync('public/_headers', 'utf8')
          writeFileSync(
            join(out, '_headers'),
            headers.replace(
              'https://*.supabase.co',
              'https://*.supabase.co ' + [...new Set(origins)].join(' '),
            ),
          )
        }
      },
    },
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 25000, hookTimeout: 30000 },
}))

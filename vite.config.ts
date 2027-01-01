import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export default defineConfig({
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
      },
    },
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 25000, hookTimeout: 30000 },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// Tesseract запрашивает словари по коду языка. Те же локальные файлы доступны без сети.
function labelLanguages(): Plugin {
  const files = ['eng', 'rus'].map((lang) => ({
    fileName: 'ocr/' + lang + '.traineddata.gz',
    source: readFileSync(
      new URL(
        './node_modules/@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz',
        import.meta.url,
      ),
    ),
  }))
  return {
    name: 'local-label-languages',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files.find((item) => req.url === server.config.base + item.fileName)
        if (!file) return next()
        res.setHeader('Content-Type', 'application/gzip')
        res.end(file.source)
      })
    },
    generateBundle() {
      for (const file of files) this.emitFile({ type: 'asset', ...file })
    },
  }
}
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/skin-diary/' : '/',
  plugins: [react(), tailwind(), labelLanguages()],
  server: {
    host: '127.0.0.1',
    fs: { strict: true, allow: [fileURLToPath(new URL('.', import.meta.url))] },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'Referrer-Policy': 'no-referrer',
    },
  },
  build: { target: 'safari16' },
}))

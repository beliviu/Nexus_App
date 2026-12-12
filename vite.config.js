import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Writes the list of built files in front of the service worker, so the app
// can open without a connection and each deploy refreshes the saved copy.
function offlineShell() {
  let outDir = 'dist'
  let files = []
  return {
    name: 'offline-shell',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    generateBundle(_, bundle) {
      // woff2 is enough for any browser that has a service worker.
      files = Object.keys(bundle).filter((name) => !/\.(map|ttf|woff)$/.test(name)).map((name) => `/${name}`)
    },
    closeBundle() {
      const list = [...new Set([...files, '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png'])].sort()
      const worker = resolve(outDir, 'sw.js')
      const index = readFileSync(resolve(outDir, 'index.html'))
      const version = createHash('sha256').update(list.join()).update(index).digest('hex').slice(0, 12)
      writeFileSync(worker, `self.__NEXUS_VERSION = '${version}'\nself.__NEXUS_FILES = ${JSON.stringify(list)}\n${readFileSync(worker, 'utf8')}`)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), offlineShell()],
})

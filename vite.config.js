import { defineConfig } from 'vite'
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import prerender from '@dotrino/prerender/vite'

// base './' → rutas relativas, para servir bajo el subdominio diamonds.dotrino.com
// (y también bajo el mirror dotrino.github.io/diamonds/). Los assets PWA viven
// en public/ y se copian tal cual a la raíz de dist/.
// <meta name="commit"> con el hash del commit del build (CONVENCIONES-APPS §3).
function commitMeta () {
  let hash = 'dev'
  try { hash = execSync('git rev-parse --short HEAD').toString().trim() } catch { /* sin git */ }
  return {
    name: 'commit-meta',
    transformIndexHtml: (html) =>
      html.replace('</head>', `  <meta name="commit" content="${hash}" />
  </head>`),
  }
}

// Escribe en dist/sw.js los archivos del build, para que la primera visita ya los deje guardados.
// Cambia la lista → cambia sw.js → el navegador instala el nuevo.
function precacheBuild () {
  let out = ''
  let files = []
  return {
    name: 'precache-build',
    apply: 'build',
    configResolved: (c) => { out = resolve(c.root, c.build.outDir) },
    writeBundle: (_o, bundle) => { files = Object.keys(bundle).filter(f => f.startsWith('assets/')).map(f => './' + f) },
    closeBundle () {
      const sw = resolve(out, 'sw.js')
      const code = readFileSync(sw, 'utf8')
      const slot = '[/* build-assets */]'
      if (!files.length || !code.includes(slot)) throw new Error('precache-build: nothing to write into sw.js')
      writeFileSync(sw, code.replace(slot, JSON.stringify(files)))
    },
  }
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    // El HTML llega con contenido para quien lo lee sin ejecutar JavaScript.
    prerender(), commitMeta(), precacheBuild()],
  base: './',
  server: { port: 3300, host: true }
})

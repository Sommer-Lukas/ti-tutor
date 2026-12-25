/** plugin.ts — Adds the static pages to the build and to the development server. */

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { ROBOTS, buildPages, buildSitemap, notFoundPage, offlinePaths } from './pages'

/** Every file with its address in the finished site. */
function buildFiles(): Map<string, string> {
  const pages = buildPages()
  return new Map([
    ...pages.map((p): [string, string] => [`${p.path}/index.html`, p.html]),
    ['404.html', notFoundPage()],
    ['sitemap.xml', buildSitemap(pages)],
    ['robots.txt', ROBOTS],
  ])
}

export const sitePages = (): Plugin => ({
  name: 'site-pages',
  // After Vite has added the finished index.html.
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const pages = buildFiles()
      for (const [fileName, source] of pages) this.emitFile({ type: 'asset', fileName, source })

      const assets = Object.keys(bundle).filter((name) => name.startsWith('assets/'))
      const index = bundle['index.html']
      if (index?.type !== 'asset') this.error('index.html is missing')
      const html = String(index.source)
      const core = assets.filter((name) => html.includes(name)).map((name) => `/${name}`)
      const files = ['/', ...core, '/Stateflow-logo.ico', '/manifest.webmanifest', ...offlinePaths().map((path) => `/${path}`)]
      const template = readFileSync(new URL('./serviceWorker.js', import.meta.url), 'utf8')
      const version = createHash('sha256').update(html).update([...pages.values()].join()).update(template).digest('hex').slice(0, 12)
      const source = template
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(files))
        .replace('__ASSETS__', JSON.stringify(assets.map((name) => `/${name}`)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  },
  configureServer(server) {
    const files = buildFiles()
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?')[0]!.replace(/^\/|\/$/g, '')
      const [name, source] = [`${path}/index.html`, path].map((n) => [n, files.get(n)] as const).find(([, s]) => s) ?? []
      if (!name || !source) return next()
      const type = name.endsWith('.xml') ? 'application/xml' : name.endsWith('.txt') ? 'text/plain' : 'text/html'
      response.setHeader('Content-Type', `${type}; charset=utf-8`)
      response.end(source)
    })
  },
})

/** plugin.ts — Adds the static pages to the build and to the development server. */

import type { Plugin } from 'vite'
import { ROBOTS, buildPages, buildSitemap, notFoundPage } from './pages'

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
  generateBundle() {
    for (const [fileName, source] of buildFiles()) this.emitFile({ type: 'asset', fileName, source })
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

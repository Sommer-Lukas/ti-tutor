/**
 * serviceWorker.js — Lets the editor start without internet.
 *
 * The build fills in the version and the files (see plugin.ts). Pages come from
 * the network first, so updates arrive at once; the stored copy is for when
 * there is no connection. Language models are stored by the AI libraries.
 */

const VERSION = '__VERSION__'
const FILES = __FILES__

const CORE = `core-${VERSION}`
/** Files loaded only when needed, such as the AI engine. */
const EXTRA = 'extra'
/** On a very slow connection the stored page is better than a long wait. */
const PATIENCE_MS = 4000

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CORE)
      // Past the browser's own cache, which may still hold the previous page.
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // The AI libraries keep their models in caches with other names.
      const outdated = (await caches.keys()).filter((name) => name.startsWith('core-') && name !== CORE)
      await Promise.all(outdated.map((name) => caches.delete(name)))
      const extra = await caches.open(EXTRA)
      for (const request of await extra.keys()) {
        const { pathname } = new URL(request.url)
        if (pathname.startsWith('/assets/') && !ASSETS.includes(pathname)) await extra.delete(request)
      }
      await self.clients.claim()
    })(),
  )
})

/** All files of this build, to remove those of earlier ones. */
const ASSETS = __ASSETS__

const OFFLINE_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Offline | Stateflow</title><style>body{font:1rem/1.6 system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem}</style>
<h1>Offline</h1><p>Diese Seite ist nicht auf dem Gerät gespeichert. <a href="/">Zum Editor</a></p>
<p lang="en">This page is not stored on your device. <a href="/">Go to the editor</a></p>`

/** Scripts are requested with an Origin header, the stored copy was not; the content is the same. */
const findStored = (request) => caches.match(request, { ignoreVary: true })

async function openPage(request, path) {
  const stored = await findStored(path)
  const loading = fetch(request)
  try {
    if (!stored) return await loading
    const timeout = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))
    return (await Promise.race([loading, timeout])) ?? stored
  } catch {
    return (
      stored ??
      new Response(OFFLINE_PAGE, {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
        },
      })
    )
  }
}

async function openAsset(request) {
  const stored = await findStored(request)
  if (stored) return stored
  const response = await fetch(request)
  if (response.status === 200) {
    const copy = response.clone()
    // A full device must not stop the file from being used.
    void caches
      .open(EXTRA)
      .then((cache) => cache.put(request, copy))
      .catch(() => {})
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(request, url.pathname))
  // Names of built files change with their content, so a stored one is always right.
  else if (url.pathname.startsWith('/assets/')) event.respondWith(openAsset(request))
  else if (FILES.includes(url.pathname)) event.respondWith(fetch(request).catch(() => findStored(url.pathname)))
})

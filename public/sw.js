// Quiddler ScoreSheet service worker.
// Hand-written on purpose: the caching this app needs is small.
// Bump CACHE_VERSION on every deploy that changes the app shell. The game shell
// below is fetched only at install, so a bump is what refreshes it.

const CACHE_VERSION = 'quiddler-v2'

// One saved copy of the game page serves every game. The page reads its game id
// from the address bar, so a game created with no signal still opens.
const SHELL_URL = '/games/shell'
const GAME_PATH = /^\/games\/[0-9a-f-]{36}$/

const PAGE_URLS = ['/', '/games', '/games/new', SHELL_URL, '/offline']
const PRECACHE_URLS = [
  ...PAGE_URLS,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-192.png',
  '/icons/maskable-512.png',
]
const ASSET_URL = /\/_next\/static\/[^"'\s\\<>()]+/g

const NETWORK_WAIT_MS = 3000

/**
 * Cache a good response and hand the original back. A failure is never stored,
 * so an error page from the proxy cannot replace a saved page.
 *
 * The clone must happen synchronously, before the response is returned. Doing
 * it inside the caches.open() callback clones a body the browser has already
 * started consuming, which throws "Response body is already used" and rejects
 * unobserved. Caching then fails silently, which matters most in the case this
 * app exists for: a weak signal at the table.
 */
function cachePut(request, response) {
  if (!response.ok) return response
  const copy = response.clone()
  caches
    .open(CACHE_VERSION)
    .then((cache) => cache.put(request, copy))
    .catch(() => {
      // A full or evicted cache must never break the response.
    })
  return response
}

/** Save the pages, then the scripts and styles they load. */
async function precache() {
  const cache = await caches.open(CACHE_VERSION)
  await cache.addAll(PRECACHE_URLS)

  const assets = new Set()
  for (const url of PAGE_URLS) {
    const page = await cache.match(url)
    for (const asset of (await page.text()).match(ASSET_URL) || []) assets.add(asset)
  }
  // One missing file must not stop the install.
  await Promise.all([...assets].map((asset) => cache.add(asset).catch(() => undefined)))
}

/**
 * The best saved copy of a page: the page itself, then the game shell for a
 * game, then the offline page. A saved redirect is skipped, because a browser
 * refuses one as the answer to a page load.
 */
async function savedPage(request) {
  const exact = await caches.match(request)
  if (exact && !exact.redirected) return exact

  if (GAME_PATH.test(new URL(request.url).pathname)) {
    const shell = await caches.match(SHELL_URL)
    if (shell && !shell.redirected) return shell
  }

  return caches.match('/offline')
}

/** Network first. No signal, a slow signal and a server error all fall back. */
function loadPage(request) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => setTimeout(reject, NETWORK_WAIT_MS)),
  ])
    .then(async (response) => {
      if (response.status >= 500) return (await savedPage(request)) || response
      return cachePut(request, response)
    })
    .catch(() => savedPage(request))
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== CACHE_VERSION).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  // Critical rule: never intercept or cache a cross-origin request.
  // Supabase must never be served from this cache. IndexedDB is the
  // offline data layer; a cached API response would serve stale scores
  // that silently disagree with local state.
  if (new URL(request.url).origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(loadPage(request))
    return
  }

  const isStaticAsset =
    request.url.includes('/_next/static/') || request.url.includes('/icons/')

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            return cachePut(request, response)
          }),
      ),
    )
    return
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        return cachePut(request, response)
      })
      .catch(() => caches.match(request)),
  )
})

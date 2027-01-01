import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'

/** Runs the real public/sw.js against an in-memory cache and a fake network. */

const SOURCE = readFileSync(fileURLToPath(new URL('../../public/sw.js', import.meta.url)), 'utf8')
const ORIGIN = 'https://quiddler.test'
const GAME = '/games/3f2b8c1a-9d4e-4f6a-8b2c-1e5d7a9c0b13'

const PAGES: Record<string, string> = {
  '/': 'home',
  '/games': 'games list',
  '/games/new': 'new game',
  '/games/shell':
    '<link href="/_next/static/css/a.css"><script src="/_next/static/chunks/a.js"></script>shell',
  '/offline': 'offline page',
}

type Mode = 'ok' | 'down' | 'broken'

function loadWorker() {
  const handlers: Record<string, (event: unknown) => void> = {}
  const stores = new Map<string, Map<string, Response>>()
  const network = { mode: 'ok' as Mode }

  const key = (request: string | { url: string }) =>
    new URL(typeof request === 'string' ? request : request.url, ORIGIN).href

  async function fetchFake(request: string | { url: string }) {
    if (network.mode === 'down') throw new TypeError('network down')
    if (network.mode === 'broken') return new Response('bad gateway', { status: 502 })
    const path = new URL(key(request)).pathname
    return new Response(PAGES[path] ?? `file ${path}`)
  }

  function openCache(name: string) {
    const store = stores.get(name) ?? new Map<string, Response>()
    stores.set(name, store)
    const add = async (request: string) => {
      const response = await fetchFake(request)
      if (!response.ok) throw new TypeError('bad response')
      store.set(key(request), response)
    }
    return {
      add,
      addAll: (requests: string[]) => Promise.all(requests.map(add)),
      put: async (request: { url: string }, response: Response) => {
        store.set(key(request), response)
      },
      match: async (request: string) => store.get(key(request))?.clone(),
    }
  }

  const caches = {
    open: async (name: string) => openCache(name),
    match: async (request: string | { url: string }) => {
      for (const store of stores.values()) {
        const hit = store.get(key(request))
        if (hit) return hit.clone()
      }
      return undefined
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  }

  vm.runInNewContext(SOURCE, {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        handlers[type] = handler
      },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches,
    fetch: fetchFake,
    URL,
    Response,
    Promise,
    setTimeout,
  })

  const settle = () => new Promise((resolve) => setImmediate(resolve))

  async function install() {
    let done: Promise<unknown> | undefined
    handlers.install({ waitUntil: (p: Promise<unknown>) => (done = p) })
    await done
  }

  async function get(path: string, mode = 'navigate') {
    let reply: Promise<Response> | undefined
    handlers.fetch({
      request: { method: 'GET', mode, url: ORIGIN + path },
      respondWith: (p: Promise<Response>) => (reply = p),
    })
    const response = await reply!
    await settle()
    return { status: response.status, body: await response.text() }
  }

  return { network, install, get, caches }
}

describe('service worker', () => {
  it('keeps the good copy of a page when the server answers with an error', async () => {
    const worker = loadWorker()
    await worker.install()

    worker.network.mode = 'broken'
    await worker.get('/games')
    worker.network.mode = 'down'

    expect((await worker.get('/games')).body).toBe('games list')
  })

  it('never stores an error response for a static file', async () => {
    const worker = loadWorker()
    await worker.install()

    worker.network.mode = 'broken'
    await worker.get('/_next/static/chunks/late.js', 'no-cors')
    worker.network.mode = 'ok'

    expect((await worker.get('/_next/static/chunks/late.js', 'no-cors')).status).toBe(200)
  })

  it.each(['down', 'broken'] as const)(
    'opens a game it has never cached when the server is %s',
    async (mode) => {
      const worker = loadWorker()
      await worker.install()
      worker.network.mode = mode

      expect((await worker.get(GAME)).body).toContain('shell')
    },
  )

  it('stores the files the game shell needs at install', async () => {
    const worker = loadWorker()
    await worker.install()

    for (const path of ['/_next/static/css/a.css', '/_next/static/chunks/a.js']) {
      expect(await worker.caches.match(path)).toBeDefined()
    }
  })

  it('shows the offline page for a path that is not a game', async () => {
    const worker = loadWorker()
    await worker.install()
    worker.network.mode = 'down'

    expect((await worker.get('/somewhere/else')).body).toBe('offline page')
  })

  it.each([
    ['/games', 'games list'],
    ['/games/new', 'new game'],
  ])('serves the saved copy of %s instead of a server error', async (path, body) => {
    const worker = loadWorker()
    await worker.install()
    worker.network.mode = 'broken'

    expect(await worker.get(path)).toEqual({ status: 200, body })
  })

  it('shows the offline page instead of a server error when it has nothing saved', async () => {
    const worker = loadWorker()
    await worker.install()
    worker.network.mode = 'broken'

    expect(await worker.get('/somewhere/else')).toEqual({ status: 200, body: 'offline page' })
  })
})

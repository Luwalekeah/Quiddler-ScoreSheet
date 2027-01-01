import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Page } from '@playwright/test'
import { expect, test as base } from './fixtures'
import { addThin, panelFor, startGame } from './helpers'

/**
 * Refresh behaviour when the server cannot be reached. A small proxy sits in
 * front of the app so the service worker sees a real network failure, which
 * behaves the same in every browser engine.
 */

type Mode = 'ok' | 'down' | 'slow' | 'error'

const test = base.extend<{ server: { origin: string; mode: Mode } }>({
  server: async ({ baseURL }, provide) => {
    const upstream = new URL(baseURL!)
    const state = { origin: '', mode: 'ok' as Mode }

    const proxy = http.createServer((req, res) => {
      if (state.mode === 'down') {
        req.socket.destroy()
        return
      }
      if (state.mode === 'error') {
        res.writeHead(502, { 'content-type': 'text/html' })
        res.end('<h1>Bad gateway</h1>')
        return
      }
      const forward = () => {
        const out = http.request(
          {
            hostname: upstream.hostname,
            port: upstream.port,
            path: req.url,
            method: req.method,
            headers: req.headers,
          },
          (reply) => {
            res.writeHead(reply.statusCode ?? 502, reply.headers)
            reply.pipe(res)
          },
        )
        out.on('error', () => res.destroy())
        req.pipe(out)
      }
      if (state.mode === 'slow') setTimeout(forward, 6000)
      else forward()
    })

    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
    state.origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
    await provide(state)
    proxy.closeAllConnections()
    proxy.close()
  },
})

async function openControlledByServiceWorker(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 20_000,
  })
}

async function playOneWord(page: Page, origin: string) {
  await openControlledByServiceWorker(page, `${origin}/games/new`)
  await startGame(page)
  await addThin(page, 'Dan')
}

for (const mode of ['down', 'slow', 'error'] as const) {
  test(`a refresh keeps a new game when the server is ${mode}`, async ({ page, server }) => {
    await playOneWord(page, server.origin)
    const gameUrl = page.url()

    server.mode = mode
    await page.reload()

    await expect(panelFor(page, 'Dan')).toContainText('26', { timeout: 15_000 })
    expect(page.url()).toBe(gameUrl)
  })
}

test('an error page never replaces the saved games list', async ({ page, server }) => {
  await openControlledByServiceWorker(page, `${server.origin}/games`)

  server.mode = 'error'
  await page.reload()
  server.mode = 'down'
  await page.reload()

  await expect(page.getByRole('heading', { name: 'Quiddler ScoreSheet' })).toBeVisible()
  await expect(page.getByText('Bad gateway')).toHaveCount(0)
})

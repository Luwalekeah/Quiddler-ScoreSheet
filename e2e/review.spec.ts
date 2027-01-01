import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { addThin, expand, panelFor, startGame } from './helpers'

async function newGame(page: Page) {
  await page.goto('/games/new')
  await startGame(page)
}

async function typeTotal(page: Page, keys: string, { replace = true } = {}) {
  await expand(page, 'Dan')
  await page.getByLabel('Enter a total instead').check()
  const total = page.getByLabel('Typed round total', { exact: true })
  await total.click()
  await total.press(replace ? 'ControlOrMeta+a' : 'End')
  await total.pressSequentially(keys)
}

test.describe('typed round total', () => {
  for (const [how, replace] of [
    ['over the old value', true],
    ['after the old value', false],
  ] as const) {
    test(`keeps its minus sign when typed ${how}`, async ({ page }) => {
      await newGame(page)
      await typeTotal(page, '-13', { replace })
      await expect(panelFor(page, 'Dan')).toContainText('-13')
    })
  }

  test('still takes a three digit total', async ({ page }) => {
    await newGame(page)
    await typeTotal(page, '125')
    await expect(panelFor(page, 'Dan')).toContainText('125')
  })

  test('has a sign button for keypads with no minus key', async ({ page }) => {
    await newGame(page)
    await typeTotal(page, '13')
    const sign = page.getByRole('button', { name: 'Negative total' })
    await sign.click()
    await expect(sign).toHaveAttribute('aria-pressed', 'true')
    await expect(panelFor(page, 'Dan')).toContainText('-13')
  })

  test('turns the challenge control off', async ({ page }) => {
    await newGame(page)
    await typeTotal(page, '20')
    await expect(page.getByLabel('Challenge adjustment', { exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Decrease challenge adjustment' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Increase challenge adjustment' })).toBeDisabled()
  })
})

test('a refresh keeps the round you were on', async ({ page }) => {
  await newGame(page)
  await page.getByRole('button', { name: '3', exact: true }).click()
  await expect(page.getByText('Round 3 of 8')).toBeVisible()

  await page.reload({ waitUntil: 'networkidle' })

  await expect(page.getByText('Round 3 of 8')).toBeVisible()
})

test.describe('no backend, no sync promise', () => {
  test('the status dialog says scores stay on this phone', async ({ page }) => {
    await newGame(page)
    await addThin(page, 'Dan')
    await page.getByRole('button', { name: /^Sync status/ }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('on this phone only')
    await expect(dialog).not.toContainText('will sync')
  })

  test('the page description and fallback pages promise no sync', async ({ page }) => {
    for (const path of ['/offline', '/login']) {
      await page.goto(path)
      // The main landmark only. The body also holds the framework's data scripts.
      await expect(page.getByRole('main')).not.toContainText(/sync/i)
      await expect(page.locator('meta[name="description"]')).not.toHaveAttribute(
        'content',
        /sync/i,
      )
    }
  })

  test('the status dialog closes on Escape and returns focus', async ({ page }) => {
    await newGame(page)
    const badge = page.getByRole('button', { name: /^Sync status/ })
    await badge.focus()
    await badge.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(badge).toBeFocused()
  })
})

test('an unknown game does not ask for a connection that cannot help', async ({ page }) => {
  await page.goto('/games/00000000-0000-4000-8000-000000000000')

  await expect(page.getByRole('main')).toContainText('This game is not saved on this phone.')
  await expect(page.getByRole('main')).not.toContainText('Reconnect')
})

test.describe('blocked or stuck storage', () => {
  // Patched on the prototype. WebKit does not keep a patch set on `indexedDB`
  // itself, so the app would read storage as if nothing were wrong.
  const failures = {
    'throws': () => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('blocked', 'SecurityError')
      }
    },
    'never answers': () => {
      IDBFactory.prototype.open = () => ({}) as IDBOpenDBRequest
    },
  }

  for (const [how, broken] of Object.entries(failures)) {
    test(`a game page says so when storage ${how}`, async ({ page }) => {
      await page.addInitScript(broken)
      await page.goto('/games/00000000-0000-4000-8000-000000000000')
      await expect(page.getByRole('main').getByRole('alert')).toContainText(
        'could not read',
        { timeout: 20_000 },
      )
    })

    test(`the games list says so when storage ${how}`, async ({ page }) => {
      await page.addInitScript(broken)
      await page.goto('/games')
      await expect(page.getByRole('main').getByRole('alert')).toContainText(
        'could not read',
        { timeout: 20_000 },
      )
    })

    test(`starting a game says so when storage ${how}`, async ({ page }) => {
      await page.addInitScript(broken)
      await page.goto('/games/new')
      for (const name of ['Dan', 'Kany']) {
        await page.getByPlaceholder('Guest name').fill(name)
        await page.getByRole('button', { name: 'Add', exact: true }).click()
      }
      await page.getByRole('button', { name: 'Start game' }).click()
      await expect(page.getByRole('alert').filter({ hasText: 'could not save' })).toBeVisible({
        timeout: 20_000,
      })
      await expect(page.getByRole('button', { name: 'Start game' })).toBeEnabled()
    })
  }
})

/** Holds the app's store, so nothing is read or written until it is released. */
async function holdStorage(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('quiddler')
        opening.onsuccess = () => {
          const store = opening.result.transaction('quiddler', 'readwrite').objectStore('quiddler')
          let held = true
          const spin = () => {
            store.count().onsuccess = () => {
              if (held) spin()
            }
          }
          spin()
          Object.assign(window, {
            releaseStorage: () => {
              held = false
            },
          })
          resolve()
        }
      }),
  )
}

/** The typed totals written to the phone for the one saved game. */
function savedTotals(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const opening = indexedDB.open('quiddler')
        opening.onsuccess = () => {
          const all = opening.result.transaction('quiddler').objectStore('quiddler').getAll()
          all.onsuccess = () => {
            const game = all.result.find((value) => value?.entries)
            const entries = Object.values(game.entries) as { manualScore: number }[]
            resolve(entries.map((entry) => entry.manualScore).sort((a, b) => b - a))
          }
        }
      }),
  )
}

test.describe('saving a change', () => {
  test('keeps every tap and key while the phone is slow to save', async ({ page }) => {
    await newGame(page)
    const manual = page.getByLabel('Enter a total instead')
    const total = page.getByLabel('Typed round total', { exact: true })
    await expand(page, 'Dan')
    await holdStorage(page)

    for (const [player, keys] of [
      ['Dan', '125'],
      ['Kany', '40'],
    ]) {
      await expand(page, player)
      await manual.click()
      await expect(manual).toBeChecked()
      await total.click()
      await total.press('ControlOrMeta+a')
      await total.pressSequentially(keys)
      await expect(total).toHaveValue(keys)
    }

    await page.evaluate(() => (window as unknown as { releaseStorage: () => void }).releaseStorage())
    await expect.poll(() => savedTotals(page)).toEqual([125, 40])
  })

  /** Every write fails from here on, as on a full phone. */
  const fillStorage = (page: Page) =>
    page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    })

  const notSaved = (page: Page) =>
    page.getByRole('alert').filter({ hasText: 'could not save your last change' })

  test('says so and takes the change back when it cannot be saved', async ({ page }) => {
    await newGame(page)
    await expand(page, 'Dan')
    await fillStorage(page)
    const manual = page.getByLabel('Enter a total instead')

    await manual.click()

    await expect(notSaved(page)).toBeVisible()
    await expect(manual).not.toBeChecked()
  })

  test('leaves Finish game usable when finishing cannot be saved', async ({ page }) => {
    await newGame(page)
    await page.getByRole('button', { name: '8', exact: true }).click()
    await fillStorage(page)
    page.on('dialog', (dialog) => void dialog.accept())

    await page.getByRole('button', { name: 'Finish game' }).click()

    await expect(notSaved(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Finish game' })).toBeEnabled()
  })
})

test('the skip link moves focus to the content', async ({ page }) => {
  await page.goto('/games')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await skip.focus()
  await expect(skip).toBeInViewport()
  await skip.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
})

test('no screen scrolls sideways at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const fits = () =>
    expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(320)

  for (const path of ['/games', '/games/new', '/offline', '/login']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await fits()
  }

  await newGame(page)
  await typeTotal(page, '125')
  await fits()
})

test('security headers are set and the policy blocks nothing', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { __csp: seen })
    document.addEventListener('securitypolicyviolation', (e) => {
      seen.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  const errors: string[] = []
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) errors.push(message.text())
  })
  const violations = () =>
    page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)

  const response = await page.goto('/games')
  const headers = response!.headers()
  expect(headers['content-security-policy']).toContain("default-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['strict-transport-security']).toContain('max-age=31536000')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(headers['permissions-policy']).toContain('camera=()')
  expect(await violations()).toEqual([])

  await newGame(page)
  await addThin(page, 'Dan')
  await page.waitForLoadState('networkidle')
  expect(await violations()).toEqual([])
  expect(errors).toEqual([])
})

import { readFileSync } from 'node:fs'
import { expect, test } from './fixtures'

// The wording is the README's, word for word. A change to one has to change both.
const NOTICE =
  'Quiddler is a trademark of Cannei, LLC. This is an unofficial score keeping tool and is not affiliated with or endorsed by the publisher.'

test('the app says it is unofficial', async ({ page }) => {
  expect(readFileSync('README.md', 'utf8').replace(/\s+/g, ' ')).toContain(NOTICE)

  await page.goto('/games')
  await expect(page.getByRole('main').getByText(NOTICE)).toBeVisible()
})

test('third party licences ship with the app', async ({ page, request }) => {
  await page.goto('/games')
  await expect(page.getByRole('link', { name: 'Open source licenses' })).toHaveAttribute(
    'href',
    '/third-party-licenses.txt',
  )

  const res = await request.get('/third-party-licenses.txt')
  expect(res.status()).toBe(200)
  const body = await res.text()

  // The two Geist fonts are served to every visitor.
  expect(body).toContain('SIL OPEN FONT LICENSE Version 1.1')
  expect(body).toContain('The Geist Project Authors')
  for (const name of ['next', 'react', 'react-dom', 'idb-keyval', '@supabase/supabase-js', 'tailwindcss']) {
    expect(body).toMatch(new RegExp(`^== ${name.replace('/', '\\/')} `, 'm'))
  }
  // The Dockerfile removes sharp and libvips, so the list must not claim them.
  expect(body).not.toMatch(/^== (sharp|@img\/)/m)
})

import { expect, type Page } from '@playwright/test'

export async function startGame(page: Page, names: string[] = ['Dan', 'Kany']) {
  for (const name of names) {
    await page.getByPlaceholder('Guest name').fill(name)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.waitForURL((url) => /\/games\/[0-9a-f-]{36}$/.test(url.pathname))
}

export function panelFor(page: Page, player: string) {
  return page.getByRole('button', { name: new RegExp(player) }).first()
}

export async function expand(page: Page, player: string) {
  const panel = panelFor(page, player)
  if ((await panel.getAttribute('aria-expanded')) !== 'true') await panel.click()
}

/** THIN scores 16, plus 10 for the only word played: the panel shows 26. */
export async function addThin(page: Page, player: string) {
  await expand(page, player)
  const input = page.getByPlaceholder('Type a word')
  await input.fill('THIN')
  await input.press('Enter')
  await expect(panelFor(page, player)).toContainText('26')
}

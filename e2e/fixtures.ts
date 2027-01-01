import { expect, test as base } from '@playwright/test'

/**
 * Every browser test imports `test` from here. Any console message or uncaught
 * error about the Content Security Policy fails the test that caused it, so a
 * policy that blocks part of the app cannot pass unnoticed.
 */

const POLICY_MESSAGE = /content[ -]security[ -]policy/i

export const test = base.extend<{ policyGuard: void }>({
  policyGuard: [
    async ({ context }, provide) => {
      const seen: string[] = []
      context.on('console', (message) => {
        if (POLICY_MESSAGE.test(message.text())) seen.push(message.text())
      })
      context.on('weberror', (webError) => {
        const { message } = webError.error()
        if (POLICY_MESSAGE.test(message)) seen.push(message)
      })

      await provide()

      expect(seen, 'Content Security Policy messages in the console').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

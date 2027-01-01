import { afterEach, describe, expect, it, vi } from 'vitest'
import { withTimeout } from './timeout'

describe('withTimeout', () => {
  afterEach(() => vi.useRealTimers())

  it('passes the result through', async () => {
    await expect(withTimeout(Promise.resolve(3))).resolves.toBe(3)
  })

  it('passes a failure through', async () => {
    await expect(withTimeout(Promise.reject(new Error('blocked')))).rejects.toThrow('blocked')
  })

  it('gives up on work that never answers', async () => {
    vi.useFakeTimers()
    const result = expect(withTimeout(new Promise(() => {}), 100)).rejects.toThrow('did not answer')
    await vi.advanceTimersByTimeAsync(100)
    await result
  })
})

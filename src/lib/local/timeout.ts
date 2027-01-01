/**
 * Storage on a phone can be blocked, which throws, or stuck, which never
 * answers. A screen waiting on it needs both to end in an error.
 */
export function withTimeout<T>(work: Promise<T>, ms = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Storage did not answer')), ms)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

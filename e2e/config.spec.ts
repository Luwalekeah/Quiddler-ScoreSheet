import { spawn } from 'node:child_process'
import { expect, test } from './fixtures'

// The image is built with no backend. Settings added to the pod later must not
// turn on the sign in gate, because the browser code cannot see them.
test('backend settings added after the build do not turn on sign in', async ({ request }) => {
  const port = 3738
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '--port', String(port)],
    {
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: 'https://backend.invalid',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'unused',
      },
      stdio: 'ignore',
    },
  )

  try {
    let status = 0
    await expect
      .poll(
        async () => {
          status = await request
            .get(`http://localhost:${port}/games`, { maxRedirects: 0, timeout: 5_000 })
            .then((r) => r.status())
            .catch(() => 0)
          return status
        },
        { timeout: 30_000 },
      )
      .not.toBe(0)
    expect(status).toBe(200)
  } finally {
    server.kill()
  }
})

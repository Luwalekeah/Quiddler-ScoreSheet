import Link from 'next/link'

/** Shown when a page cannot load: no signal, or the server is failing. */
export default function OfflinePage() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center"
    >
      <h1 className="text-xl font-semibold">This page did not load</h1>
      <p className="max-w-sm text-muted">
        Your games are saved on this phone. Open one and keep scoring.
      </p>
      <Link
        href="/games"
        className="min-h-touch inline-flex items-center justify-center rounded-lg bg-accent px-6 font-medium text-accent-contrast"
      >
        Your games
      </Link>
    </main>
  )
}

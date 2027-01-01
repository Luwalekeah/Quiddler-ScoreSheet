export default function CheckEmailPage() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center"
    >
      <h1 className="text-xl font-semibold">Check your email</h1>
      <p className="max-w-sm text-muted">
        If that address has an account, a sign-in link is on its way. Open it
        on this phone to continue.
      </p>
    </main>
  )
}

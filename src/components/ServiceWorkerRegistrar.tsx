'use client'

import { useEffect } from 'react'

/**
 * Registers /sw.js once the window has loaded. Production only: dev's hot
 * reload and a cached service worker do not mix.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Registration failing must never block the app from rendering.
      })
    }

    // The effect can run after the load event has already fired.
    if (document.readyState === 'complete') {
      register()
      return
    }

    window.addEventListener('load', register)
    return () => window.removeEventListener('load', register)
  }, [])

  return null
}

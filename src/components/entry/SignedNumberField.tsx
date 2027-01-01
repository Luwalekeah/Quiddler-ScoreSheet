'use client'

import { useState, type ReactNode } from 'react'
import { parseSignedDraft } from '@/lib/signed'

export interface SignedNumberFieldProps {
  value: number
  onChange: (next: number) => void
  signLabel: (negative: boolean) => string
  className: string
  id?: string
  ariaLabel?: string
  disabled?: boolean
  /** Rendered between the input and the sign button. */
  children?: ReactNode
}

/**
 * A whole number that can be negative, with a button for the sign.
 *
 * Two things this has to get right, both learned the hard way:
 *
 * 1. A controlled `type="number"` input reports an empty string while the user
 *    has typed only "-". Parsing that to 0 and writing it back wipes the minus
 *    before the digits arrive, so "-13" silently became 13. The sign flipped and
 *    the player was awarded points they had lost. Hence `type="text"` plus a
 *    draft string, so partial input survives until it parses.
 *
 * 2. `inputMode="numeric"` gives iOS a keypad with no minus key. Typing a
 *    negative is impossible on the target device, so the sign is a button.
 */
export default function SignedNumberField({
  value,
  onChange,
  signLabel,
  className,
  id,
  ariaLabel,
  disabled,
  children,
}: SignedNumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [lastValue, setLastValue] = useState(value)

  // Drop the draft when the value changes from elsewhere, such as the steppers,
  // the sign toggle, or a sync from another phone. Adjusted during render
  // rather than in an effect, so there is no discarded intermediate paint.
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(null)
  }

  const negative = value < 0

  function commitDraft(raw: string) {
    setDraft(raw)
    const parsed = parseSignedDraft(raw)
    if (parsed !== null) onChange(parsed)
  }

  function blur() {
    if (draft !== null && parseSignedDraft(draft) === null) onChange(0)
    setDraft(null)
  }

  return (
    <>
      <input
        id={id}
        aria-label={ariaLabel}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        disabled={disabled}
        value={draft ?? String(value)}
        onChange={(e) => commitDraft(e.target.value.replace(/[^0-9-]/g, ''))}
        onBlur={blur}
        className={className}
      />
      {children}
      <button
        type="button"
        aria-pressed={negative}
        disabled={disabled || value === 0}
        onClick={() => onChange(-value)}
        className={`min-h-touch rounded-lg border px-3 text-sm font-medium ${
          negative ? 'border-danger bg-chip-double text-danger' : 'border-control bg-surface'
        }`}
      >
        {signLabel(negative)}
      </button>
    </>
  )
}

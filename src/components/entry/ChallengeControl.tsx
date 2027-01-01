'use client'

import SignedNumberField from './SignedNumberField'

export interface ChallengeControlProps {
  value: number
  onChange: (next: number) => void
  disabled?: boolean
}

/**
 * Challenge adjustment. Losing a challenge is the only way a played round ends
 * below zero, so entering a negative has to work. SignedNumberField holds the
 * two rules that make it work on a phone.
 */
export default function ChallengeControl({ value, onChange, disabled }: ChallengeControlProps) {
  return (
    <div aria-disabled={disabled} className={disabled ? 'opacity-50' : undefined}>
      <label htmlFor="challenge-adjustment" className="text-sm font-medium">
        Challenge adjustment
      </label>
      <p className="mt-1 text-sm text-muted">
        Subtract the value of the challenged word from whoever lost the challenge.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="Decrease challenge adjustment"
          disabled={disabled}
          onClick={() => onChange(value - 1)}
          className="min-h-touch min-w-touch rounded-lg border border-control text-lg font-semibold"
        >
          &minus;
        </button>
        <SignedNumberField
          id="challenge-adjustment"
          value={value}
          onChange={onChange}
          disabled={disabled}
          signLabel={(negative) => (negative ? 'Lost challenge' : 'Won challenge')}
          className="tabular min-h-touch w-20 rounded-lg border border-control bg-surface px-2 text-center"
        >
          <button
            type="button"
            aria-label="Increase challenge adjustment"
            disabled={disabled}
            onClick={() => onChange(value + 1)}
            className="min-h-touch min-w-touch rounded-lg border border-control text-lg font-semibold"
          >
            +
          </button>
        </SignedNumberField>
      </div>
    </div>
  )
}

/** Shared Linear text-input chrome — surface-1 panel, 8px radius, hairline border, lavender focus ring */
export const fieldChrome =
  'rounded-md border bg-surface-1 transition-colors duration-150 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25'

export const fieldChromeIdle = 'border-hairline hover:border-hairline-strong'
export const fieldChromeError = 'border-destructive ring-2 ring-destructive/25'
export const fieldChromeFocus = 'border-primary ring-2 ring-primary/25'

export const controlInput =
  'h-9 w-full rounded-md border border-hairline bg-surface-1 px-3 text-sm font-normal text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-50 disabled:cursor-not-allowed'

export const controlSelect =
  'h-9 w-full rounded-md border border-hairline bg-surface-1 px-3 pr-8 text-sm font-normal text-ink focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 cursor-pointer appearance-none disabled:opacity-50 disabled:cursor-not-allowed'

/** Reference / code cells — Linear Mono + tabular nums */
export const monoRef = 'text-ref text-ink-muted'

/** Numeric table cells — Inter tabular nums */
export const monoNum = 'text-sm font-medium text-ink tabular-nums'

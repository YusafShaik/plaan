import { type ButtonHTMLAttributes, forwardRef } from 'react'
import { cn } from '../../lib/cn'

export type ButtonVariant =
  | 'primary'
  | 'brand'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'inverse'
  | 'destructive'
  | 'success'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
}

/** Mercury: primary CTAs are pills; outline/filter chrome stays soft-rect */
const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover border border-transparent rounded-full shadow-none',
  brand:
    'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover border border-transparent rounded-full shadow-none',
  /* Mercury home secondary CTAs: soft gray fill, not lavender */
  secondary:
    'bg-surface-2 text-ink hover:bg-surface-3 border border-transparent rounded-full shadow-none',
  outline:
    'bg-surface-1 text-ink border border-hairline hover:bg-surface-2 hover:border-hairline-strong rounded-full shadow-none',
  ghost:
    'bg-transparent text-ink-subtle hover:bg-surface-2 hover:text-ink border border-transparent rounded-md shadow-none',
  inverse:
    'bg-ink text-ink-foreground hover:bg-ink-muted border border-transparent rounded-full shadow-none',
  destructive:
    'bg-destructive text-destructive-foreground hover:opacity-90 border border-transparent rounded-full shadow-none',
  success:
    'bg-success text-success-foreground hover:opacity-90 border border-transparent rounded-full shadow-none',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] leading-[1.2] gap-1.5',
  md: 'h-9 px-4 text-[14px] leading-[1.2] gap-1.5',
  lg: 'h-10 px-5 text-[14px] leading-[1.2] gap-2',
  icon: 'h-8 w-8 p-0',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={cn(
          'inline-flex items-center justify-center font-medium transition-colors duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas',
          'disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
          variantStyles[variant],
          sizeStyles[size],
          size === 'icon' && variant !== 'outline' && variant !== 'ghost'
            ? 'rounded-full'
            : size === 'icon'
              ? 'rounded-md'
              : null,
          className
        )}
        {...props}
      >
        {isLoading ? (
          <span className="flex items-center gap-2">
            <svg
              className="h-4 w-4 animate-spin text-current"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>{children}</span>
          </span>
        ) : (
          children
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'

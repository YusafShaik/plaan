import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  className?: string
}

/**
 * Mercury modal — crisp 12px card over frosted backdrop, no corner close chrome or divider lines.
 * @see https://mobbin.com/screens/07a9bae9-1c3f-469d-898e-091fb727b1fe
 */
export function Modal({ isOpen, onClose, children, className }: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }

    if (isOpen) {
      document.body.style.overflow = 'hidden'
      window.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-ink/[0.16] backdrop-blur-[8px] animate-mercury-overlay"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 my-auto w-full max-w-[460px] rounded-xl border border-hairline/80 bg-surface-1 p-7 shadow-panel text-ink animate-mercury-modal',
          className
        )}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export function ModalHeader({
  title,
  subtitle,
  badge,
  onClose,
  disabled,
  showClose = false,
}: {
  title: ReactNode
  subtitle?: ReactNode
  badge?: ReactNode
  onClose?: () => void
  disabled?: boolean
  /** Mercury centered modals omit top-right X chrome by default; opt in only when needed. */
  showClose?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4 pb-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[18px] leading-[1.35] font-medium tracking-[-0.015em] text-ink">
            {title}
          </h2>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-subtle">{subtitle}</p>
        )}
      </div>
      {showClose && onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={disabled}
          aria-label="Close"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="h-4 w-4 stroke-[1.6]" />
        </button>
      )}
    </div>
  )
}

export function ModalFooter({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-2.5 pt-3',
        className
      )}
    >
      {children}
    </div>
  )
}

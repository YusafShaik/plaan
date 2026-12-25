import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { DocumentWorkspace } from './DocumentWorkspace'

export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  confirmationTitle?: string
  focused?: boolean
  busy?: boolean
}

export function Modal({ isOpen, onClose, children, className, confirmationTitle, focused, busy }: ModalProps) {
  const confirmation = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const panel = confirmation.current
    if (!isOpen || !confirmationTitle || !panel) return
    const trigger = document.activeElement
    panel.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [isOpen, confirmationTitle])

  useEffect(() => {
    if (!isOpen || !confirmationTitle) return
    const handleKeyDown = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== confirmation.current || event.defaultPrevented) return
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'Tab') {
        const buttons = Array.from(confirmation.current?.querySelectorAll('button:not(:disabled)') ?? [])
        const first = buttons[0]
        const last = buttons.at(-1)
        if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
          event.preventDefault()
          const next = event.shiftKey ? last : first
          if (next instanceof HTMLElement) next.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, confirmationTitle])

  if (!isOpen) return null

  if (!confirmationTitle) {
    return (
      <DocumentWorkspace onClose={onClose} busy={busy}>
        <div className="min-h-0 w-full flex-1 overflow-auto overscroll-contain sm:[scrollbar-gutter:stable_both-edges]">
          <div className={cn(
            'mx-auto w-full max-w-[680px] px-5 sm:px-8 max-h-none! overflow-visible!',
            className,
            focused && 'max-w-[552px]!',
            'px-5! pt-9! pb-12! sm:px-8! sm:pt-14! sm:pb-16!'
          )}>
            {children}
          </div>
        </div>
      </DocumentWorkspace>
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-ink/15 animate-mercury-overlay"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={confirmation}
        role="alertdialog"
        aria-label={confirmationTitle}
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
    <div data-entry-heading className="flex items-start justify-between gap-4 pb-1">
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
      data-entry-footer
      className={cn(
        'flex items-center justify-end gap-2.5 pt-3',
        className
      )}
    >
      {children}
    </div>
  )
}

export function FormDisclosure({ label, summary, open, onToggle, children }: {
  label: string
  summary?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const id = useId()
  const pendingInvalidField = useRef(false)
  return (
    <div className="rounded-lg border border-hairline bg-surface-2/45">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none"
      >
        <span className="font-medium text-ink">{label}</span>
        {summary && !open && <span className="ml-auto min-w-0 truncate text-xs text-ink-subtle">{summary}</span>}
        <ChevronDown className={cn('size-4 shrink-0 text-ink-subtle', (!summary || open) && 'ml-auto', open && 'rotate-180')} />
      </button>
      <div
        id={id}
        hidden={!open}
        onInvalidCapture={(event) => {
          if (open) return
          event.preventDefault()
          const field = event.target
          if (pendingInvalidField.current || !(field instanceof HTMLInputElement)) return
          pendingInvalidField.current = true
          onToggle()
          requestAnimationFrame(() => {
            pendingInvalidField.current = false
            if (field.isConnected) field.reportValidity()
          })
        }}
        className="space-y-4 border-t border-hairline px-3.5 py-4"
      >
        {children}
      </div>
    </div>
  )
}

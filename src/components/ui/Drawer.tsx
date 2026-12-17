import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface DrawerProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  width?: 'sm' | 'md' | 'lg'
}

const widthMap: Record<NonNullable<DrawerProps['width']>, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[540px]',
  lg: 'max-w-[640px]',
}

/**
 * Mercury floating slide-over detail card on right edge.
 * @see https://mobbin.com/screens/ab396cd3-c0ba-4e77-8120-021479762645
 */
export function Drawer({
  isOpen,
  onClose,
  children,
  className,
  width = 'lg',
}: DrawerProps) {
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
    <div className="fixed inset-0 z-[200] flex justify-end sm:p-3">
      <div
        className="fixed inset-0 bg-ink/[0.04] animate-mercury-overlay"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 flex h-full w-full flex-col sm:rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel overflow-y-auto p-6 sm:p-7 animate-mercury-drawer',
          widthMap[width],
          className
        )}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export function DrawerCloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer shrink-0"
      title="Close"
      aria-label="Close"
    >
      <X className="h-4 w-4 stroke-[1.6]" />
    </button>
  )
}

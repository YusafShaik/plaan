import { useContext, useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { RecordPaneContext } from './recordPaneContext'

export interface DrawerProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  width?: 'sm' | 'md' | 'lg'
  recordKey?: number | string
  title?: string
  headerActions?: ReactNode
}

const widthMap: Record<NonNullable<DrawerProps['width']>, string> = {
  sm: 'md:max-w-[440px]',
  md: 'md:max-w-[540px]',
  lg: 'md:max-w-[640px]',
}

const desktopPanel = '(min-width: 48rem)'
const splitPanel = '(min-width: 64rem)'
const isDesktop = () => window.matchMedia(desktopPanel).matches
const fitsSplit = () => window.matchMedia(splitPanel).matches

function subscribeToPanelWidth(update: () => void) {
  const queries = [window.matchMedia(desktopPanel), window.matchMedia(splitPanel)]
  queries.forEach((query) => query.addEventListener('change', update))
  return () => queries.forEach((query) => query.removeEventListener('change', update))
}

export function Drawer({
  isOpen,
  onClose,
  children,
  className,
  width = 'lg',
  recordKey,
  title,
  headerActions,
}: DrawerProps) {
  const desktop = useSyncExternalStore(subscribeToPanelWidth, isDesktop)
  const split = useSyncExternalStore(subscribeToPanelWidth, fitsSplit)
  const inRecordPane = useContext(RecordPaneContext)
  const embedded = inRecordPane && split
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const scrollContainer = body.current ?? panel.current
    scrollContainer?.scrollTo({ top: 0, behavior: 'instant' })
  }, [isOpen, recordKey, embedded])

  useEffect(() => {
    if (!isOpen) return
    const element = panel.current
    const trigger = document.activeElement
    if (trigger instanceof HTMLElement && trigger !== document.body) opener.current = trigger
    element?.focus({ preventScroll: true })
    return () => {
      if (!element?.contains(document.activeElement) && document.activeElement !== document.body) return
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true })
    }
  }, [isOpen, embedded])

  useEffect(() => {
    if (!embedded || !isOpen) return
    const trigger = document.activeElement
    if (!(trigger instanceof HTMLElement) || !trigger.closest('tr[tabindex]') || panel.current?.contains(trigger)) return
    opener.current = trigger
    panel.current?.focus({ preventScroll: true })
  }, [isOpen, embedded, recordKey])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[aria-modal="true"]:not([data-record-panel])')) return
      const panels = document.querySelectorAll('[data-record-panel]')
      if (panels[panels.length - 1] === panel.current) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const content = (
    <div
      ref={panel}
      data-record-panel
      data-inline-record={embedded || undefined}
      role={embedded ? 'region' : 'dialog'}
      aria-label={title ? undefined : 'Record details'}
      aria-labelledby={title ? titleId : undefined}
      aria-modal={desktop ? undefined : true}
      tabIndex={-1}
      className={cn(
        'pointer-events-auto relative flex w-full flex-col bg-surface-1 text-ink outline-none',
        title ? 'overflow-hidden' : 'overflow-x-hidden overflow-y-auto overscroll-contain p-5 md:p-6',
        embedded
          ? 'max-h-[64dvh] rounded-xl border border-hairline shadow-xs animate-workspace-enter'
          : 'h-full animate-mercury-drawer md:w-[55vw] md:rounded-2xl md:border md:border-hairline md:shadow-lg',
        !embedded && widthMap[width],
        className
      )}
    >
      {title ? (
        <>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline bg-surface-1 px-4 py-2.5 sm:px-5">
            <span id={titleId} className="min-w-0 text-[13px] font-medium text-ink [overflow-wrap:anywhere]">{title}</span>
            <div className="flex shrink-0 items-center gap-1">
              {headerActions}
              <DrawerCloseButton onClick={onClose} />
            </div>
          </header>
          <div ref={body} className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {children}
          </div>
        </>
      ) : children}
    </div>
  )

  const drawer = <RecordPaneContext.Provider value={false}>{content}</RecordPaneContext.Provider>

  if (embedded) return drawer

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[190] flex justify-end md:p-4">
      {drawer}
    </div>,
    document.body
  )
}

export function DrawerIconButton({ children, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn('flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none', className)}
      {...props}
    >
      {children}
    </button>
  )
}

export function DrawerCloseButton({ onClick }: { onClick: () => void }) {
  return (
    <DrawerIconButton onClick={onClick} title="Close" aria-label="Close">
      <X aria-hidden className="size-4 stroke-[1.6]" />
    </DrawerIconButton>
  )
}

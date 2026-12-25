import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { MandrenLogo } from './MandrenLogo'

interface DocumentWorkspaceProps {
  title?: string
  onClose: () => void
  busy?: boolean
  children: ReactNode
}

const openWorkspaces: HTMLElement[] = []
let appWasInert = false

export function DocumentWorkspace({ title, onClose, busy, children }: DocumentWorkspaceProps) {
  const workspace = useRef<HTMLDivElement>(null)
  const headingId = useId()
  const { organization } = useAuth()
  const organizationName = organization?.name?.trim()

  useEffect(() => {
    const current = workspace.current
    if (!current) return
    const trigger = document.activeElement
    const app = document.getElementById('root')
    const previous = openWorkspaces.at(-1)
    if (previous) previous.inert = true
    else if (app) {
      appWasInert = app.inert
      app.inert = true
    }
    openWorkspaces.push(current)
    current.focus({ preventScroll: true })
    return () => {
      const wasTop = openWorkspaces.at(-1) === current
      openWorkspaces.splice(openWorkspaces.indexOf(current), 1)
      if (!wasTop) return
      const visible = openWorkspaces.at(-1)
      if (visible) visible.inert = false
      else if (app) app.inert = appWasInert
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
      else visible?.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const current = workspace.current
    const heading = current?.querySelector('h1, h2, h3')
    if (title || !heading || !current) return
    if (!heading.id) heading.id = headingId
    current.setAttribute('aria-labelledby', heading.id)
  }, [headingId, title])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = workspace.current
      if (!current || event.defaultPrevented) return
      const dialogs = document.querySelectorAll('[aria-modal="true"]')
      if (dialogs[dialogs.length - 1] !== current) return
      if (event.key === 'Escape' && !busy) {
        event.preventDefault()
        onClose()
      }
      if (event.key !== 'Tab' || !current.contains(document.activeElement)) return
      const tabbable = Array.from(current.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length)
      const first = tabbable[0]
      const last = tabbable.at(-1)
      const focused = document.activeElement
      if (event.shiftKey ? focused === first || focused === current : focused === last) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  return createPortal(
    <div
      ref={workspace}
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Record workspace'}
      tabIndex={-1}
      data-document-workspace
      className="fixed inset-0 z-[195] flex flex-col overflow-hidden bg-surface-1 text-ink outline-none animate-workspace-enter"
    >
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-hairline/70 px-5 sm:h-[76px] sm:px-10">
        <MandrenLogo compact subtitle={organizationName} />
        <button
          type="button"
          aria-label="Close workspace"
          title="Close (Esc)"
          disabled={busy}
          onClick={onClose}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        >
          <X className="size-5 stroke-[1.5]" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {children}
      </div>
    </div>,
    document.body
  )
}

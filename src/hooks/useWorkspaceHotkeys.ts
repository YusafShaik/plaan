import { useEffect, useRef, useState } from 'react'
import { navigatePlaan } from '../lib/navigate'

const CHORD_ROUTES: Record<string, string> = {
  d: 'dashboard',
  v: 'approvals',
  r: 'reports',
  p: 'procurement',
  i: 'inventory',
  m: 'manufacturing',
  q: 'quality',
  c: 'crm',
  s: 'sales',
  l: 'dispatch',
  f: 'finance',
  w: 'maintenance',
  a: 'master-data',
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  )
}

function hasOpenDialog(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null ||
    Boolean(document.activeElement?.closest('[data-record-panel]'))
}

/**
 * Global workspace keyboard shortcuts:
 * - G + <key> chord navigation
 * - C contextual create on the active view
 * - / focus active SearchInput
 */
export function useWorkspaceHotkeys(enabled = true) {
  const [chordPending, setChordPending] = useState(false)
  const chordRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!enabled) return

    const clearChord = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      chordRef.current = false
      setChordPending(false)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (isEditableTarget(e.target) || hasOpenDialog()) {
        clearChord()
        return
      }

      const key = e.key.toLowerCase()

      if (chordRef.current) {
        clearChord()
        const targetTab = CHORD_ROUTES[key]
        if (targetTab) {
          e.preventDefault()
          navigatePlaan({ tab: targetTab })
        }
        return
      }

      if (key === 'g') {
        e.preventDefault()
        chordRef.current = true
        setChordPending(true)
        timerRef.current = window.setTimeout(clearChord, 750)
        return
      }

      if (key === '/') {
        const searchEl = document.querySelector<HTMLInputElement>(
          '[data-plaan-search="true"]'
        )
        if (searchEl) {
          e.preventDefault()
          searchEl.focus()
          searchEl.select()
        }
        return
      }

      if (key === 'c') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('plaan_create'))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [enabled])

  return { chordPending }
}

/**
 * J / K (and ArrowDown / ArrowUp) row cursor + Enter to open the focused item.
 */
export function useTableCursor<T>(
  rows: T[],
  onOpen?: (row: T) => void,
  disabled = false
) {
  const [rawCursorIndex, setCursorIndex] = useState<number>(-1)
  const cursorIndex = rawCursorIndex >= rows.length ? -1 : rawCursorIndex

  useEffect(() => {
    if (disabled || rows.length === 0) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      if (isEditableTarget(e.target) || hasOpenDialog()) return

      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault()
        setCursorIndex((i) => Math.min(rows.length - 1, i < 0 ? 0 : i + 1))
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault()
        setCursorIndex((i) => Math.max(0, i <= 0 ? 0 : i - 1))
      } else if (e.key === 'Enter' && onOpen && cursorIndex >= 0 && rows[cursorIndex]) {
        e.preventDefault()
        onOpen(rows[cursorIndex])
      } else if (e.key === 'Escape' && cursorIndex >= 0) {
        setCursorIndex(-1)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [disabled, rows, cursorIndex, onOpen])

  return { cursorIndex, setCursorIndex }
}

/**
 * Listen for global `C` hotkey (`plaan_create`) so the active module opens
 * its primary creation modal immediately.
 */
export function useCreateHotkey(onTrigger: () => void, active = true) {
  const ref = useRef(onTrigger)
  useEffect(() => {
    ref.current = onTrigger
  }, [onTrigger])

  useEffect(() => {
    if (!active) return
    const handler = () => ref.current()
    window.addEventListener('plaan_create', handler)
    return () => window.removeEventListener('plaan_create', handler)
  }, [active])
}

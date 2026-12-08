import {
  useState,
  useRef,
  useEffect,
  useMemo,
  useLayoutEffect,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Check, Search } from 'lucide-react'
import { cn } from '../../lib/cn'
import {
  fieldChrome,
  fieldChromeError,
  fieldChromeFocus,
  fieldChromeIdle,
} from './fieldStyles'

export interface SelectOption {
  value: string | number
  label: string
  meta?: string
  disabled?: boolean
}

export interface SelectProps {
  label?: string
  value?: string | number
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  error?: string
  actionButton?: ReactNode
  className?: string
  /** Dense table-row control (h-8) without stacked label chrome */
  dense?: boolean
  rightElement?: ReactNode
  /** Enable search filter inside menu (defaults to true when >6 options) */
  searchable?: boolean
}

export function Select({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select option...',
  disabled = false,
  error,
  actionButton,
  className,
  dense = false,
  rightElement,
  searchable,
}: SelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [menuPos, setMenuPos] = useState<{
    top: number
    left: number
    width: number
    openUp: boolean
  } | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const showSearch = searchable ?? options.length > 6

  const selectedOption = options.find(
    (opt) => String(opt.value) === String(value ?? '')
  )

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.meta && opt.meta.toLowerCase().includes(q))
    )
  }, [options, query])

  const updatePosition = () => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const spaceBelow = window.innerHeight - rect.bottom
    const openUp = spaceBelow < 260 && rect.top > spaceBelow
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: Math.max(rect.width, dense ? 260 : rect.width),
      openUp,
    })
  }

  useLayoutEffect(() => {
    if (!isOpen) return
    updatePosition()
    const onScrollOrResize = () => updatePosition()
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('scroll', onScrollOrResize, true)
    return () => {
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('scroll', onScrollOrResize, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, dense])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const frame = requestAnimationFrame(() => {
      setQuery('')
      setActiveIdx(0)
      if (showSearch) {
        searchInputRef.current?.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [isOpen, showSearch])

  const selectOption = (opt: SelectOption) => {
    if (opt.disabled) return
    onChange(String(opt.value))
    setIsOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        if (!disabled) setIsOpen(true)
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setIsOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(filteredOptions.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && filteredOptions[activeIdx]) {
      e.preventDefault()
      selectOption(filteredOptions[activeIdx])
    }
  }

  const menu =
    isOpen &&
    menuPos &&
    createPortal(
      <div
        ref={menuRef}
        role="listbox"
        style={{
          position: 'fixed',
          top: menuPos.top,
          left: Math.min(menuPos.left, window.innerWidth - menuPos.width - 12),
          width: menuPos.width,
          transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
        }}
        className="z-[400] rounded-lg border border-hairline-strong bg-surface-4 p-1 shadow-panel text-ink"
      >
        {showSearch && (
          <div className="relative p-1 pb-1.5 border-b border-hairline mb-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-subtle pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActiveIdx(0)
              }}
              onKeyDown={handleKeyDown}
              placeholder="Filter..."
              className="h-8 w-full rounded-md border border-hairline bg-surface-1 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-primary"
            />
          </div>
        )}
        <div className="max-h-60 overflow-auto">
          {filteredOptions.length === 0 ? (
            <div className="p-3 text-center text-xs text-ink-subtle">
              No matching options
            </div>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = String(opt.value) === String(value ?? '')
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  disabled={opt.disabled}
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => selectOption(opt)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors',
                    opt.disabled
                      ? 'opacity-40 cursor-not-allowed text-ink-subtle'
                      : 'cursor-pointer',
                    !opt.disabled &&
                      (isSelected
                        ? 'bg-brand-soft font-medium text-ink'
                        : idx === activeIdx
                          ? 'bg-surface-2 text-ink'
                          : 'text-ink-muted hover:bg-surface-2 hover:text-ink')
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    {opt.meta && (
                      <span className="font-mono text-[11px] text-ink-subtle">
                        {opt.meta}
                      </span>
                    )}
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </span>
                </button>
              )
            })
          )}
        </div>
        {actionButton && (
          <div className="border-t border-hairline mt-1 pt-1">{actionButton}</div>
        )}
      </div>,
      document.body
    )

  if (dense || !label) {
    return (
      <div className={cn('relative w-full', className)} ref={containerRef}>
        {dense && label && (
          <span className="mb-1 block text-xs font-medium text-ink-subtle select-none">
            {label}
          </span>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          onKeyDown={handleKeyDown}
          aria-expanded={isOpen}
          className={cn(
            dense
              ? 'flex h-9 w-full items-center justify-between rounded-md border border-hairline bg-surface-1 px-3 text-sm transition-colors hover:border-hairline-strong focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
              : cn(
                  'flex h-10 w-full items-center justify-between rounded-md border bg-surface-1 px-3 py-2 text-sm transition-colors',
                  'focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 cursor-pointer',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  error ? fieldChromeError : fieldChromeIdle,
                  isOpen && fieldChromeFocus
                ),
            selectedOption ? 'text-ink' : 'text-ink-tertiary'
          )}
        >
          <span className="truncate text-left">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-ink-subtle shrink-0 transition-transform duration-150',
              isOpen && 'rotate-180'
            )}
          />
        </button>
        {menu}
        {error && (
          <p className="mt-1 text-xs text-destructive">{error}</p>
        )}
      </div>
    )
  }

  return (
    <div className={cn('w-full', className)} ref={containerRef}>
      <div
        className={cn(
          'group relative flex min-h-14 w-full flex-col justify-center px-3.5 py-2',
          fieldChrome,
          error
            ? fieldChromeError
            : isOpen
              ? fieldChromeFocus
              : fieldChromeIdle,
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink-subtle select-none leading-none">
            {label}
          </span>
          {rightElement}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          onKeyDown={handleKeyDown}
          aria-expanded={isOpen}
          className="mt-1.5 flex w-full items-center justify-between border-0 bg-transparent p-0 text-left text-sm text-ink focus:outline-none cursor-pointer disabled:cursor-not-allowed"
        >
          <span
            className={cn(
              'truncate',
              !selectedOption && 'text-ink-tertiary font-normal'
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-ink-subtle shrink-0 transition-transform duration-150',
              isOpen && 'rotate-180'
            )}
          />
        </button>
        {menu}
      </div>
      {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
    </div>
  )
}

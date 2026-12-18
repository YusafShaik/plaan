import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckCircle2,
  Download,
  FileText,
  Maximize2,
  Minus,
  Plus,
  Printer,
} from 'lucide-react'
import { Button } from './Button'
import { Badge, type BadgeVariant } from './Badge'
import { DrawerCloseButton } from './Drawer'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'

export interface DocumentPreviewColumn {
  label: string
  align?: 'left' | 'center' | 'right'
  widthClass?: string
}

export interface DocumentPreviewRow {
  cells: Array<{
    primary: string
    secondary?: string
    mono?: boolean
    bold?: boolean
    tone?: BadgeVariant
  }>
}

export interface DocumentPreviewTotal {
  label: string
  value: string
  emphasis?: boolean
  dividerAbove?: boolean
}

export interface DocumentPreviewActivityItem {
  label: string
  meta?: string
  state: 'done' | 'active' | 'pending'
}

export interface DocumentPreviewData {
  id: number
  docType: string
  docNumber: string
  subtitle: string
  orgName: string
  statusLabel: string
  statusVariant: BadgeVariant
  heroAmount?: string
  heroLabel?: string
  heroHeadline?: string
  metaRows: Array<{ label: string; value: string; mono?: boolean }>
  leftParty: { eyebrow: string; title: string; lines: string[] }
  rightParty: { eyebrow: string; title: string; lines: string[] }
  columns: DocumentPreviewColumn[]
  rows: DocumentPreviewRow[]
  subTables?: Array<{
    title: string
    columns: DocumentPreviewColumn[]
    rows: DocumentPreviewRow[]
  }>
  totals?: DocumentPreviewTotal[]
  notesTitle?: string
  notes?: string
  signatures?: string[]
  inspectorDetails: Array<{ label: string; value: string; mono?: boolean }>
  activity: DocumentPreviewActivityItem[]
  pdfEndpoint: string
  onDownloadPdf: () => Promise<void>
}

export interface DocumentPreviewModalProps {
  isOpen: boolean
  document: DocumentPreviewData | null
  onClose: () => void
}

const DOT_COLOR: Record<DocumentPreviewActivityItem['state'], string> = {
  done: 'bg-success',
  active: 'bg-primary',
  pending: 'border border-hairline-strong bg-transparent',
}

export function DocumentPreviewModal({
  isOpen,
  document: doc,
  onClose,
}: DocumentPreviewModalProps) {
  const [zoom, setZoom] = useState(1)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      window.document.body.style.overflow = 'hidden'
      window.addEventListener('keydown', handleKey)
    }
    return () => {
      window.document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKey)
    }
  }, [isOpen, onClose])

  if (!isOpen || !doc) return null

  const initials = doc.orgName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')

  const handleDownload = async () => {
    setIsDownloading(true)
    try {
      await doc.onDownloadPdf()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download PDF.')
    } finally {
      setIsDownloading(false)
    }
  }

  const handlePrint = async () => {
    setIsPrinting(true)
    try {
      const token = localStorage.getItem('plaan_token')
      const res = await fetch(`/api/v1${doc.pdfEndpoint}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Unable to open PDF for printing.')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const win = window.open(url, '_blank', 'noopener,noreferrer')
      if (win) {
        win.addEventListener('load', () => {
          try {
            win.print()
          } catch {
            // Browser PDF viewer handles print action natively
          }
        })
      } else {
        window.print()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to print document.')
    } finally {
      setIsPrinting(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[3px] animate-mercury-overlay"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${doc.docType} ${doc.docNumber}`}
        className="relative z-10 flex h-[90vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-hairline bg-surface-1 text-ink shadow-panel animate-mercury-modal"
      >
        {/* Top chrome bar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-hairline bg-surface-1 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileText className="h-4 w-4 text-ink-subtle shrink-0" />
            <span className="text-ref truncate font-medium text-ink">{doc.docNumber}</span>
            <Badge variant={doc.statusVariant} size="sm">
              {doc.statusLabel}
            </Badge>
            {doc.heroAmount && (
              <span className="hidden sm:inline text-xs font-medium tabular-nums text-ink-muted">
                {doc.heroAmount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPrinting}
              onClick={() => void handlePrint()}
            >
              <Printer className="h-3.5 w-3.5 text-ink-subtle" />
              {isPrinting ? 'Preparing...' : 'Print'}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
            >
              <Download className="h-3.5 w-3.5" />
              {isDownloading ? 'Downloading...' : 'Download PDF'}
            </Button>
            <DrawerCloseButton onClick={onClose} />
          </div>
        </header>

        {/* Split body: Mercury Slate Viewport + Right Inspector Rail */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Paper Viewport */}
          <div className="relative min-h-0 flex-1 overflow-hidden bg-surface-2">
            {/* Floating Zoom Controls */}
            <div className="absolute top-3 left-3 z-20 flex flex-col overflow-hidden rounded-lg border border-hairline-strong bg-surface-2/95 backdrop-blur shadow-card">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center text-ink-muted hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer border-b border-hairline"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
                className="flex h-8 w-8 items-center justify-center text-ink-muted hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer border-b border-hairline"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="flex h-8 w-8 items-center justify-center text-ink-muted hover:bg-surface-3 hover:text-ink transition-colors cursor-pointer"
                title={`Reset zoom (${Math.round(zoom * 100)}%)`}
                aria-label="Reset zoom"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable Paper Surface */}
            <div className="h-full w-full overflow-auto px-4 py-8 sm:px-10">
              <div
                className="mx-auto origin-top transition-transform duration-150"
                style={{
                  width: 680,
                  transform: `scale(${zoom})`,
                  marginBottom: zoom > 1 ? `${(zoom - 1) * 760}px` : undefined,
                }}
              >
                <article className="overflow-hidden rounded-xl border border-hairline bg-surface-1 text-ink shadow-xs">
                  <div className="space-y-6 p-9 sm:p-11">
                    {/* Sheet Header */}
                    <div className="flex items-start justify-between gap-6 border-b border-hairline/70 pb-5">
                      <div>
                        <h1 className="text-[26px] font-normal leading-tight tracking-[-0.025em] text-ink">
                          {doc.docType}
                        </h1>
                        <p className="mt-1 text-[12px] text-ink-subtle">{doc.subtitle}</p>

                        <dl className="mt-5 grid grid-cols-[115px_1fr] gap-y-1 text-[12px]">
                          {doc.metaRows.map((m) => (
                            <div key={m.label} className="contents">
                              <dt className="text-ink-tertiary">{m.label}</dt>
                              <dd
                                className={cn(
                                  'font-medium text-ink',
                                 m.mono && 'text-[11.5px] tabular-nums'
                                )}
                              >
                                {m.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-xs font-medium tracking-tight text-primary">
                          {initials || 'PL'}
                        </div>
                        <span className="text-[11.5px] font-medium text-ink-subtle">
                          {doc.orgName}
                        </span>
                      </div>
                    </div>

                    {/* Open Two-Column Parties */}
                    <div className="grid grid-cols-2 gap-8 pt-1 text-[12px]">
                      <div>
                        <p className="text-[11px] text-ink-subtle">{doc.leftParty.eyebrow}</p>
                        <p className="mt-1 font-semibold text-ink">{doc.leftParty.title}</p>
                        <div className="mt-0.5 space-y-0.5 text-ink-muted">
                          {doc.leftParty.lines.map((line, i) => (
                            <p key={i}>{line}</p>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-[11px] text-ink-subtle">{doc.rightParty.eyebrow}</p>
                        <p className="mt-1 font-semibold text-ink">{doc.rightParty.title}</p>
                        <div className="mt-0.5 space-y-0.5 text-ink-muted">
                          {doc.rightParty.lines.map((line, i) => (
                            <p key={i}>{line}</p>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Hero Callout */}
                    {doc.heroHeadline && (
                      <p className="pt-1 text-[15px] font-medium tracking-[-0.015em] text-ink tabular-nums">
                        {doc.heroHeadline}
                      </p>
                    )}

                    {/* Clean Borderless Table */}
                    <table className="w-full border-collapse text-[12px]">
                      <thead>
                        <tr className="border-t border-hairline-strong border-b border-hairline text-[11px] font-normal text-ink-tertiary">
                          {doc.columns.map((col) => (
                            <th
                              key={col.label}
                              className={cn(
                                'py-2 font-medium',
                                col.align === 'right'
                                  ? 'text-right'
                                  : col.align === 'center'
                                    ? 'text-center'
                                    : 'text-left',
                                col.widthClass
                              )}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {doc.rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={doc.columns.length}
                              className="py-5 text-center text-ink-subtle"
                            >
                              No line items recorded
                            </td>
                          </tr>
                        ) : (
                          doc.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.cells.map((cell, cIdx) => {
                                const align = doc.columns[cIdx]?.align ?? 'left'
                                return (
                                  <td
                                    key={cIdx}
                                    className={cn(
                                      'py-2.5 align-top',
                                      align === 'right'
                                        ? 'text-right'
                                        : align === 'center'
                                          ? 'text-center'
                                          : 'text-left',
                                      cell.mono && 'text-[11.5px] tabular-nums',
                                      cell.bold ? 'font-semibold text-ink' : 'text-ink-muted'
                                    )}
                                  >
                                    {cell.tone ? (
                                      <span
                                        className={cn(
                                          'inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                                          cell.tone === 'success' && 'bg-success-soft text-success',
                                          cell.tone === 'destructive' && 'bg-destructive-soft text-destructive',
                                          cell.tone === 'warning' && 'bg-warning-soft text-warning',
                                          cell.tone === 'neutral' && 'bg-surface-2 text-ink-muted'
                                        )}
                                      >
                                        {cell.primary}
                                      </span>
                                    ) : (
                                      <>
                                        <div>{cell.primary}</div>
                                        {cell.secondary && (
                                          <div className="mt-0.5 text-[10.5px] text-ink-subtle tabular-nums">
                                            {cell.secondary}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </td>
                                )
                              })}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>

                    {/* Sub-tables (e.g. HSN / SAC Tax Summary) */}
                    {doc.subTables && doc.subTables.map((sub) => (
                      <div key={sub.title} className="space-y-1.5 pt-1">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-ink-tertiary">
                          {sub.title}
                        </p>
                        <table className="w-full border-collapse text-[11.5px]">
                          <thead>
                            <tr className="border-t border-hairline-strong border-b border-hairline text-[10.5px] font-normal text-ink-tertiary">
                              {sub.columns.map((col) => (
                                <th
                                  key={col.label}
                                  className={cn(
                                    'py-1.5 font-medium',
                                    col.align === 'right'
                                      ? 'text-right'
                                      : col.align === 'center'
                                        ? 'text-center'
                                        : 'text-left',
                                    col.widthClass
                                  )}
                                >
                                  {col.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-hairline">
                            {sub.rows.map((r, rIdx) => (
                              <tr key={rIdx}>
                                {r.cells.map((cell, cIdx) => {
                                  const align = sub.columns[cIdx]?.align ?? 'left'
                                  return (
                                    <td
                                      key={cIdx}
                                      className={cn(
                                        'py-1.5',
                                        align === 'right'
                                          ? 'text-right'
                                          : align === 'center'
                                            ? 'text-center'
                                            : 'text-left',
                                        cell.mono && 'tabular-nums',
                                        cell.bold ? 'font-semibold text-ink' : 'text-ink-muted'
                                      )}
                                    >
                                      {cell.primary}
                                    </td>
                                  )
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}

                    {/* Notes & Borderless Totals */}
                    <div className="flex flex-col sm:flex-row justify-between gap-6 pt-1 text-[12px]">
                      <div className="flex-1 text-ink-muted">
                        {doc.notes && (
                          <>
                            <p className="text-[11px] font-medium text-ink-subtle">
                              {doc.notesTitle ?? 'Notes'}
                            </p>
                            <p className="mt-1 whitespace-pre-line leading-relaxed">{doc.notes}</p>
                          </>
                        )}
                      </div>

                      {doc.totals && doc.totals.length > 0 && (
                        <div className="w-full sm:w-[240px] space-y-1.5">
                          {doc.totals.map((t) => (
                            <div
                              key={t.label}
                              className={cn(
                                'flex items-center justify-between gap-4',
                                t.dividerAbove && 'border-t border-hairline-strong pt-2 mt-1.5',
                                t.emphasis ? 'font-semibold text-ink' : 'text-ink-subtle'
                              )}
                            >
                              <span>{t.label}</span>
                              <span
                                className={cn(
                                  'tabular-nums',
                                  t.dividerAbove ? 'text-[14px]' : 'text-[12px]'
                                )}
                              >
                                {t.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Optional Signatory Line */}
                    {doc.signatures && doc.signatures.length > 0 && (
                      <div
                        className="grid gap-6 pt-8 text-[11px] text-ink-subtle"
                        style={{
                          gridTemplateColumns: `repeat(${doc.signatures.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {doc.signatures.map((role) => (
                          <div key={role} className="border-t border-hairline-strong pt-1.5">
                            {role}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              </div>
            </div>
          </div>

          {/* Right Inspector Rail */}
          <aside className="w-full lg:w-[310px] shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-hairline bg-surface-1 p-5 space-y-5">
            <div>
              <p className="text-xs font-medium text-ink-subtle">
                {doc.heroLabel ?? 'Document Summary'}
              </p>
              {doc.heroAmount && (
                <p className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.6px] tabular-nums text-ink">
                  {doc.heroAmount}
                </p>
              )}
              <div className="mt-2">
                <Badge variant={doc.statusVariant}>{doc.statusLabel}</Badge>
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <h3 className="text-xs font-semibold text-ink">Details</h3>
              <dl className="mt-3 space-y-2.5 text-xs">
                {doc.inspectorDetails.map((item) => (
                  <div key={item.label} className="flex items-start justify-between gap-3">
                    <dt className="text-ink-subtle shrink-0">{item.label}</dt>
                    <dd
                      className={cn(
                        'text-right font-medium text-ink break-words min-w-0',
                        item.mono && 'text-[11.5px] tabular-nums'
                      )}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="border-t border-hairline pt-4">
              <h3 className="text-xs font-semibold text-ink">Activity</h3>
              <ul className="mt-3 space-y-3">
                {doc.activity.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    {item.state === 'done' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-success shrink-0" />
                    ) : (
                      <span
                        className={cn(
                          'mt-1.5 h-2 w-2 rounded-full shrink-0',
                          DOT_COLOR[item.state]
                        )}
                        aria-hidden
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink">{item.label}</p>
                      {item.meta && (
                        <p className="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
                          {item.meta}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>,
    window.document.body
  )
}

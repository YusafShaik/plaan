import { useEffect, useMemo, useState } from 'react'
import { Check, CheckCheck, Download, X } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { DocumentPreviewModal, type DocumentPreviewData } from '../../components/ui/DocumentPreviewModal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { DateField } from '../../components/ui/DateField'
import { Input, Textarea } from '../../components/ui/Input'
import { Alert } from '../../components/ui/Alert'
import { useAuth } from '../../hooks/useAuth'
import { cn } from '../../lib/cn'
import { toast } from '../../lib/feedback'
import { formatQuantity, formatShortDate } from '../../lib/format'
import type {
  InspectionParameterResult,
  IncomingInspectionParameterResultPayload,
} from '../../types/quality'

export type InspectionWorkbenchStatus = 'PENDING' | 'DRAFT' | 'COMPLETED'

export interface InspectionWorkbenchParameter {
  id: number
  parameterName: string
  acceptanceCriteria: string
  result: InspectionParameterResult | null
}

export interface InspectionWorkbenchRecord {
  id: number
  inspectionNumber: string
  status: InspectionWorkbenchStatus
  receivedQuantity: number
  unitOfMeasure: string
  inspectionDate: string | null
  acceptedQuantity: number | null
  remarks: string | null
  inspectedByName: string | null
  parameters: InspectionWorkbenchParameter[]
}

export interface InspectionMetaItem {
  label: string
  value: string
  mono?: boolean
}

export interface InspectionSavePayload {
  inspectionDate: string | null
  acceptedQuantity: number | null
  remarks: string | null
  complete: boolean
  parameterResults: IncomingInspectionParameterResultPayload[]
}

export interface InspectionWorkbenchDrawerProps<T extends InspectionWorkbenchRecord> {
  isOpen: boolean
  inspectionId: number | null
  title: string
  fetchById: (id: number) => Promise<T>
  saveDraft: (id: number, payload: InspectionSavePayload) => Promise<T>
  completeInspection: (id: number, payload: InspectionSavePayload) => Promise<T>
  getMetaItems: (record: T) => InspectionMetaItem[]
  onDownloadPdf?: (id: number, inspectionNumber: string) => Promise<void>
  buildPreview?: (record: T, orgName: string) => DocumentPreviewData
  onClose: () => void
  onCompleted: () => void
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function statusBadge(status: InspectionWorkbenchStatus) {
  if (status === 'COMPLETED') return <Badge variant="success">Completed</Badge>
  if (status === 'DRAFT') return <Badge variant="neutral">Draft</Badge>
  return <Badge variant="warning">Pending</Badge>
}

export function InspectionWorkbenchDrawer<T extends InspectionWorkbenchRecord>({
  isOpen,
  inspectionId,
  title,
  fetchById,
  saveDraft,
  completeInspection,
  getMetaItems,
  onDownloadPdf,
  buildPreview,
  onClose,
  onCompleted,
}: InspectionWorkbenchDrawerProps<T>) {
  const { organization } = useAuth()
  const [inspection, setInspection] = useState<T | null>(null)
  const [inspectionDate, setInspectionDate] = useState(todayIso())
  const [acceptedQty, setAcceptedQty] = useState('')
  const [remarks, setRemarks] = useState('')
  const [results, setResults] = useState<Record<number, InspectionParameterResult | null>>({})
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    Promise.resolve().then(() => {
      if (!mounted) return
      if (!isOpen || inspectionId == null) {
        setInspection(null)
        setError(null)
        return
      }

      setIsLoading(true)
      setError(null)
      fetchById(inspectionId)
        .then((data) => {
          if (!mounted) return
          setInspection(data)
          setInspectionDate(data.inspectionDate ?? todayIso())
          const accepted =
            data.acceptedQuantity != null ? data.acceptedQuantity : data.receivedQuantity
          setAcceptedQty(String(accepted))
          setRemarks(data.remarks ?? '')
          const map: Record<number, InspectionParameterResult | null> = {}
          data.parameters.forEach((p) => {
            map[p.id] = p.result
          })
          setResults(map)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          if (!mounted) return
          setError(err instanceof Error ? err.message : 'Failed to load inspection.')
          setIsLoading(false)
        })
    })

    return () => {
      mounted = false
    }
  }, [isOpen, inspectionId, fetchById])

  const received = inspection?.receivedQuantity ?? 0
  const acceptedNum = Number(acceptedQty)
  const rejectedNum = useMemo(() => {
    if (!Number.isFinite(acceptedNum)) return 0
    return Math.max(0, received - acceptedNum)
  }, [acceptedNum, received])

  const readOnly = inspection?.status === 'COMPLETED'

  const buildPayload = (complete: boolean): InspectionSavePayload => ({
    inspectionDate: inspectionDate || null,
    acceptedQuantity: Number.isFinite(acceptedNum) ? acceptedNum : null,
    remarks: remarks.trim() || null,
    complete,
    parameterResults: Object.entries(results).map(([parameterId, result]) => ({
      parameterId: Number(parameterId),
      result,
    })),
  })

  const handleMarkAllPass = () => {
    if (!inspection || readOnly || isSaving) return
    const next: Record<number, InspectionParameterResult | null> = {}
    inspection.parameters.forEach((p) => {
      next[p.id] = 'PASS'
    })
    setResults(next)
  }

  const handleSaveDraft = async () => {
    if (!inspection || readOnly) return
    setIsSaving(true)
    setError(null)
    try {
      const updated = await saveDraft(inspection.id, buildPayload(false))
      setInspection(updated)
      toast.success(`Inspection ${updated.inspectionNumber} saved as draft`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save draft.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleComplete = async () => {
    if (!inspection || readOnly) return
    setIsSaving(true)
    setError(null)
    try {
      await completeInspection(inspection.id, buildPayload(true))
      toast.success(`Inspection ${inspection.inspectionNumber} completed`)
      onCompleted()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete inspection.')
      setIsSaving(false)
    }
  }

  const acceptedPct =
    received > 0 && Number.isFinite(acceptedNum)
      ? Math.min(100, Math.max(0, (acceptedNum / received) * 100))
      : 0

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      {isLoading ? (
        <div className="py-20 text-center">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="mt-3 text-xs text-ink-subtle">Loading inspection...</p>
        </div>
      ) : !inspection ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-3.5">
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            <DrawerCloseButton onClick={onClose} />
          </div>
          {error && <Alert variant="destructive">{error}</Alert>}
        </div>
      ) : (
        <div className="flex flex-col gap-6 pb-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-ink-tertiary">{title}</span>
            <DrawerCloseButton onClick={onClose} />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="tabular-nums text-[22px] font-normal tracking-tight text-ink">
                {inspection.inspectionNumber}
              </h2>
              {statusBadge(inspection.status)}
            </div>

            {(buildPreview || onDownloadPdf) && (
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isSaving}
                  title="Preview Inspection Report & Download PDF"
                  onClick={() => {
                    if (buildPreview) {
                      setIsPreviewOpen(true)
                    } else if (onDownloadPdf) {
                      void onDownloadPdf(inspection.id, inspection.inspectionNumber).catch(
                        (err: unknown) =>
                          toast.error(err instanceof Error ? err.message : 'Failed to download PDF.')
                      )
                    }
                  }}
                >
                  <Download className="h-3.5 w-3.5 text-ink-subtle" />
                  PDF
                </Button>
              </div>
            )}
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}

          <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
            {getMetaItems(inspection).map((meta) => (
              <div key={meta.label} className="flex items-center justify-between py-2.5 gap-4">
                <span className="text-ink-subtle shrink-0">{meta.label}</span>
                <span
                  className={cn(
                    'font-medium text-ink truncate text-right',
                    meta.mono && 'tabular-nums'
                  )}
                >
                  {meta.value}
                </span>
              </div>
            ))}
          </div>

          <DateField
            label="Inspection date"
            value={inspectionDate}
            onChange={(e) => setInspectionDate(e.target.value)}
            disabled={readOnly || isSaving}
          />

          <section className="space-y-2.5">
            {(() => {
              const totalParams = inspection.parameters.length
              const evaluatedCount = inspection.parameters.filter(
                (p) => results[p.id] === 'PASS' || results[p.id] === 'FAIL'
              ).length
              return (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-[12.5px] font-medium text-ink-subtle">
                      Inspection parameters
                    </h3>
                    {totalParams > 0 && (
                      <span
                        className={cn(
                          'text-[11.5px] tabular-nums',
                          !readOnly && evaluatedCount < totalParams
                            ? 'font-medium text-warning'
                            : 'text-ink-tertiary'
                        )}
                      >
                        · {evaluatedCount}/{totalParams} checked
                      </span>
                    )}
                  </div>
                  {!readOnly && totalParams > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleMarkAllPass}
                      disabled={isSaving}
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all pass
                    </Button>
                  )}
                </div>
              )
            })()}

            <div className="divide-y divide-hairline/60 border-y border-hairline/60">
              {inspection.parameters.map((param) => {
                const current = results[param.id]
                const needsSelection = !readOnly && current == null
                return (
                  <div
                    key={param.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-ink">{param.parameterName}</p>
                        {needsSelection && (
                          <span className="text-[11px] font-medium text-warning shrink-0">
                            Select result
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-subtle mt-0.5">
                        {param.acceptanceCriteria}
                      </p>
                    </div>
                    <div
                      role="group"
                      aria-label={`${param.parameterName} result`}
                      className={cn(
                        'inline-flex items-center gap-0.5 rounded-lg border p-0.5 shrink-0 self-start sm:self-center',
                        needsSelection
                          ? 'border-warning/45 bg-warning-soft/25'
                          : 'border-hairline bg-surface-2'
                      )}
                    >
                      {(['PASS', 'FAIL'] as const).map((opt) => {
                        const selected = current === opt
                        const isPass = opt === 'PASS'
                        return (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={selected}
                            disabled={readOnly || isSaving}
                            onClick={() =>
                              setResults((prev) => ({ ...prev, [param.id]: opt }))
                            }
                            className={cn(
                              'inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition-all cursor-pointer disabled:cursor-default',
                              selected
                                ? isPass
                                  ? 'bg-success text-primary-foreground shadow-xs'
                                  : 'bg-destructive text-primary-foreground shadow-xs'
                                : cn(
                                    'text-ink-subtle hover:bg-surface-1 hover:text-ink',
                                    readOnly && 'opacity-40'
                                  )
                            )}
                          >
                            {isPass ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.2]" />
                            ) : (
                              <X className="h-3.5 w-3.5 stroke-[2.2]" />
                            )}
                            <span>{isPass ? 'Pass' : 'Fail'}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="space-y-3 pt-2">
            <h3 className="text-[12.5px] font-medium text-ink-subtle">Inspection result</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Accepted quantity *"
                type="number"
                min={0}
                max={received}
                step="any"
                value={acceptedQty}
                onChange={(e) => setAcceptedQty(e.target.value)}
                disabled={readOnly || isSaving}
              />
              <Input
                label="Rejected quantity"
                value={formatQuantity(rejectedNum)}
                disabled
                readOnly
                className="[&_input]:tabular-nums"
              />
            </div>

            <Textarea
              label="Remarks"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              disabled={readOnly || isSaving}
              placeholder="Required when quantity is rejected or a parameter fails"
            />

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-success font-medium">
                  Accepted {formatQuantity(Number.isFinite(acceptedNum) ? Math.max(0, acceptedNum) : 0)}{' '}
                  {inspection.unitOfMeasure}
                </span>
                <span
                  className={cn(
                    'font-medium',
                    rejectedNum > 0 ? 'text-destructive' : 'text-ink-subtle'
                  )}
                >
                  Rejected {formatQuantity(rejectedNum)} {inspection.unitOfMeasure}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-md bg-destructive/20 overflow-hidden flex">
                <div
                  className="h-full bg-success transition-all duration-200"
                  style={{ width: `${acceptedPct}%` }}
                />
                {rejectedNum > 0 && (
                  <div
                    className="h-full bg-destructive transition-all duration-200"
                    style={{ width: `${100 - acceptedPct}%` }}
                  />
                )}
              </div>
            </div>
          </section>

          {!readOnly ? (
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="button" variant="secondary" onClick={handleSaveDraft} disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save draft'}
              </Button>
              <Button type="button" variant="primary" onClick={handleComplete} disabled={isSaving}>
                {isSaving ? 'Completing...' : 'Complete inspection'}
              </Button>
            </div>
          ) : (
            inspection.inspectedByName && (
              <p className="text-xs text-ink-subtle border-t border-hairline/60 pt-3">
                Inspected by {inspection.inspectedByName}
                {inspection.inspectionDate
                  ? ` on ${formatShortDate(inspection.inspectionDate)}`
                  : ''}
              </p>
            )
          )}

          <DocumentAttachmentsPanel
            entityType={
              title.toLowerCase().includes('incoming')
                ? 'INCOMING_INSPECTION'
                : 'FINISHED_GOODS_INSPECTION'
            }
            entityId={inspection.id}
            title="Inspection photos & lab certificates"
          />
        </div>
      )}

      <DocumentPreviewModal
        isOpen={isPreviewOpen && !!inspection && !!buildPreview}
        document={
          isPreviewOpen && inspection && buildPreview
            ? buildPreview(inspection, organization?.name || 'Plaan')
            : null
        }
        onClose={() => setIsPreviewOpen(false)}
      />
    </Drawer>
  )
}

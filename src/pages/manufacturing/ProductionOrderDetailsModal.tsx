import { useState, useEffect, useCallback } from 'react'
import {
  CheckCircle2,
  Ban,
  Download,
  Pencil,
  Trash2,
  PackageCheck,
  AlertTriangle,
  RefreshCw,
  FileText,
  ChevronRight,
  Package,
  Play,
  Pause,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import { toast } from '../../lib/feedback'
import { manufacturingService } from '../../services/manufacturingService'
import { documentService } from '../../services/documentService'
import { qualityService } from '../../services/qualityService'
import type { IpqcDisposition } from '../../types/quality'
import { CreateMaterialIssueModal } from './CreateMaterialIssueModal'
import { RecordMaterialConsumptionModal } from './RecordMaterialConsumptionModal'
import { ReturnMaterialsModal } from './ReturnMaterialsModal'
import { ReceiveFinishedGoodsModal } from './ReceiveFinishedGoodsModal'
import { CloseProductionOrderModal } from './CloseProductionOrderModal'
import { ShortCloseModal } from './ShortCloseModal'
import type {
  ProductionOrder,
  ProductionOrderStatus,
  ProductionOrderAvailability,
  MaterialIssue,
  MaterialConsumption,
  MaterialReturn,
  MaterialTransaction,
  ProductionReceipt,
} from '../../types/manufacturing'

const STATUS_BADGE: Record<ProductionOrderStatus, { variant: BadgeVariant; label: string }> = {
  DRAFT: { variant: 'neutral', label: 'Draft' },
  RELEASED: { variant: 'info', label: 'Released' },
  IN_PROGRESS: { variant: 'warning', label: 'In progress' },
  COMPLETED: { variant: 'success', label: 'Completed' },
  CLOSED: { variant: 'neutral', label: 'Closed' },
  CANCELLED: { variant: 'destructive', label: 'Cancelled' },
}

export interface ProductionOrderDetailsModalProps {
  isOpen: boolean
  order: ProductionOrder | null
  onClose: () => void
  onEdit?: (order: ProductionOrder) => void
  onRelease?: (id: number) => Promise<void>
  onCancel?: (id: number) => Promise<void>
  onDelete?: (id: number) => Promise<void>
  onDownloadPdf?: (orderId: number, orderNumber: string) => Promise<void>
  onOrderUpdated?: () => void
}

export function ProductionOrderDetailsModal({
  isOpen,
  order,
  onClose,
  onEdit,
  onRelease,
  onCancel,
  onDelete,
  onDownloadPdf,
  onOrderUpdated,
}: ProductionOrderDetailsModalProps) {
  const { organization } = useAuth()
  const [currentOrder, setCurrentOrder] = useState<ProductionOrder | null>(order)
  const [availability, setAvailability] = useState<ProductionOrderAvailability | null>(null)
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)

  const [transactions, setTransactions] = useState<MaterialTransaction[]>([])
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false)
  const [editingDraftIssue, setEditingDraftIssue] = useState<MaterialIssue | null>(null)

  const [isConsumptionModalOpen, setIsConsumptionModalOpen] = useState(false)
  const [editingDraftConsumption, setEditingDraftConsumption] =
    useState<MaterialConsumption | null>(null)

  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false)
  const [editingDraftReturn, setEditingDraftReturn] = useState<MaterialReturn | null>(null)

  const [receipts, setReceipts] = useState<ProductionReceipt[]>([])
  const [isLoadingReceipts, setIsLoadingReceipts] = useState(false)
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)
  const [editingDraftReceipt, setEditingDraftReceipt] =
    useState<ProductionReceipt | null>(null)

  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false)
  const [isShortCloseModalOpen, setIsShortCloseModalOpen] = useState(false)
  const [isSubmittingAction, setIsSubmittingAction] = useState(false)
  const [completingOpId, setCompletingOpId] = useState<number | null>(null)
  const [opSetupMins, setOpSetupMins] = useState('0')
  const [opActualMins, setOpActualMins] = useState('')
  const [opScrapQty, setOpScrapQty] = useState('0')
  const [opOperatorName, setOpOperatorName] = useState('')
  const [ipqcOpId, setIpqcOpId] = useState<number | null>(null)
  const [ipqcSample, setIpqcSample] = useState('0')
  const [ipqcPassed, setIpqcPassed] = useState('0')
  const [ipqcFailed, setIpqcFailed] = useState('0')
  const [ipqcDisposition, setIpqcDisposition] = useState<IpqcDisposition>('PASSED')
  const [ipqcMeasured, setIpqcMeasured] = useState('')
  const [ipqcNotes, setIpqcNotes] = useState('')
  const [isSavingIpqc, setIsSavingIpqc] = useState(false)

  const currency = organization?.baseCurrency || 'INR'

  const effectiveOrder = currentOrder || order

  const handleDownloadPdf = async () => {
    if (!effectiveOrder) return
    setIsDownloadingPdf(true)
    try {
      if (onDownloadPdf) {
        await onDownloadPdf(effectiveOrder.id, effectiveOrder.orderNumber)
      } else {
        await manufacturingService.downloadProductionOrderPdf(
          effectiveOrder.id,
          effectiveOrder.orderNumber
        )
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to download PDF')
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  const fetchAvailability = useCallback((orderId: number) => {
    manufacturingService
      .getMaterialAvailability(orderId)
      .then(setAvailability)
      .catch((err: unknown) => console.error('Failed to fetch material availability:', err))
  }, [])

  const fetchTransactions = useCallback((orderId: number) => {
    setIsLoadingTransactions(true)
    manufacturingService
      .getMaterialTransactions(orderId)
      .then((res) => {
        setTransactions(res)
        setIsLoadingTransactions(false)
      })
      .catch((err: unknown) => {
        console.error('Failed to fetch transactions:', err)
        setIsLoadingTransactions(false)
      })
  }, [])

  const fetchReceipts = useCallback((orderId: number) => {
    setIsLoadingReceipts(true)
    manufacturingService
      .getProductionReceiptsByProductionOrder(orderId)
      .then((res) => {
        setReceipts(res)
        setIsLoadingReceipts(false)
      })
      .catch((err: unknown) => {
        console.error('Failed to fetch production receipts:', err)
        setIsLoadingReceipts(false)
      })
  }, [])

  const reloadAll = useCallback(
    (orderId: number) => {
      fetchAvailability(orderId)
      fetchTransactions(orderId)
      fetchReceipts(orderId)
      manufacturingService
        .getProductionOrderById(orderId)
        .then((fresh) => setCurrentOrder(fresh))
        .catch(console.error)
    },
    [fetchAvailability, fetchTransactions, fetchReceipts]
  )

  useEffect(() => {
    if (isOpen && order) {
      Promise.resolve().then(() => {
        setCurrentOrder(order)
        setActionError(null)
        reloadAll(order.id)
      })
    } else {
      Promise.resolve().then(() => {
        setCurrentOrder(null)
        setAvailability(null)
        setTransactions([])
        setReceipts([])
        setActionError(null)
        setIsIssueModalOpen(false)
        setEditingDraftIssue(null)
        setIsConsumptionModalOpen(false)
        setEditingDraftConsumption(null)
        setIsReturnModalOpen(false)
        setEditingDraftReturn(null)
        setIsReceiptModalOpen(false)
        setEditingDraftReceipt(null)
      })
    }
  }, [isOpen, order, reloadAll])

  if (!isOpen || !effectiveOrder) return null

  const badge = STATUS_BADGE[effectiveOrder.status] ?? {
    variant: 'neutral',
    label: effectiveOrder.status,
  }

  const handleCompleteProduction = async () => {
    setIsSubmittingAction(true)
    setActionError(null)
    try {
      const updated = await manufacturingService.completeProductionOrder(effectiveOrder.id)
      setCurrentOrder(updated)
      reloadAll(effectiveOrder.id)
      onOrderUpdated?.()
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to complete production order.')
    } finally {
      setIsSubmittingAction(false)
    }
  }

  const handleTransactionClick = async (tx: MaterialTransaction) => {
    if (tx.status !== 'DRAFT') return
    try {
      if (tx.transactionType === 'MATERIAL_ISSUE') {
        const issue = await manufacturingService.getMaterialIssueById(tx.id)
        if (issue.status === 'DRAFT') {
          setEditingDraftIssue(issue)
          setIsIssueModalOpen(true)
        }
      } else if (tx.transactionType === 'MATERIAL_CONSUMPTION') {
        const consumption = await manufacturingService.getMaterialConsumptionById(tx.id)
        if (consumption.status === 'DRAFT') {
          setEditingDraftConsumption(consumption)
          setIsConsumptionModalOpen(true)
        }
      } else if (tx.transactionType === 'MATERIAL_RETURN') {
        const ret = await manufacturingService.getMaterialReturnById(tx.id)
        if (ret.status === 'DRAFT') {
          setEditingDraftReturn(ret)
          setIsReturnModalOpen(true)
        }
      }
    } catch (err) {
      console.error(err)
    }
  }

  const displayItems = effectiveOrder.items.map((it) => {
    const availItem = availability?.items.find((a) => a.materialId === it.materialId)
    const required = it.requiredQuantity
    const issued = it.issuedQuantity ?? availItem?.issuedQuantity ?? 0
    const consumed = it.consumedQuantity ?? availItem?.consumedQuantity ?? 0
    const returned = it.returnedQuantity ?? availItem?.returnedQuantity ?? 0
    const remaining = it.remainingQuantity ?? Math.max(0, issued - consumed - returned)

    return {
      id: it.id,
      materialId: it.materialId,
      materialCode: it.materialCode,
      materialName: it.materialName,
      requiredQuantity: required,
      issuedQuantity: issued,
      consumedQuantity: consumed,
      returnedQuantity: returned,
      remainingQuantity: remaining,
      onHandQuantity: availItem?.onHandQuantity ?? it.onHandQuantity ?? 0,
      physicalOnHandQuantity: availItem?.physicalOnHandQuantity ?? it.physicalOnHandQuantity,
      reservedQuantity: availItem?.reservedQuantity ?? it.reservedQuantity ?? 0,
      availableQuantity: availItem?.availableQuantity ?? it.availableQuantity,
      unitOfMeasure: it.unitOfMeasure,
    }
  })

  const hasRemainingMaterials = displayItems.some((it) => it.remainingQuantity > 0)
  const hasPostedTransactions = transactions.some((t) => t.status === 'POSTED')
  const hasPostedConsumption = transactions.some(
    (t) => t.transactionType === 'MATERIAL_CONSUMPTION' && t.status === 'POSTED'
  )
  const hasPostedReceipts = receipts.some((r) => r.status === 'POSTED')

  const orderedQty = effectiveOrder.productionQuantity || 0
  const receivedQty = effectiveOrder.receivedQuantity ?? 0
  const pendingQty =
    effectiveOrder.pendingProductionQuantity ?? Math.max(0, orderedQty - receivedQty)
  const progressPercent =
    effectiveOrder.productionProgress !== undefined &&
    effectiveOrder.productionProgress !== null
      ? effectiveOrder.productionProgress
      : orderedQty > 0
        ? Math.min(100, Math.round((receivedQty / orderedQty) * 100))
        : 0

  const canCancelOrder =
    effectiveOrder.status !== 'CANCELLED' &&
    effectiveOrder.status !== 'IN_PROGRESS' &&
    effectiveOrder.status !== 'COMPLETED' &&
    effectiveOrder.status !== 'CLOSED' &&
    !hasPostedTransactions &&
    !hasPostedReceipts &&
    !!onCancel

  const hasQualityCounts =
    (effectiveOrder.qualityPendingQuantity ?? 0) > 0 ||
    (effectiveOrder.qualityAcceptedQuantity ?? 0) > 0 ||
    (effectiveOrder.qualityRejectedQuantity ?? 0) > 0

  const hasOperations = (effectiveOrder.operations?.length ?? 0) > 0

  const hasCosting =
    (effectiveOrder.actualMaterialCost ?? 0) > 0 ||
    (effectiveOrder.plannedMaterialCost ?? 0) > 0 ||
    (effectiveOrder.actualLaborCost ?? 0) > 0 ||
    (effectiveOrder.plannedLaborCost ?? 0) > 0 ||
    (effectiveOrder.overheadCost ?? 0) > 0 ||
    (effectiveOrder.totalActualCost ?? 0) > 0 ||
    Boolean(effectiveOrder.shortClosed)

  const hasHeroActions =
    (effectiveOrder.status === 'DRAFT' && (onEdit || onRelease || onDelete)) || canCancelOrder

  return (
    <>
      <Drawer isOpen={isOpen} onClose={onClose} width="lg">
        <div className="space-y-6 pb-2">
          {/* Top utility bar — matches Mercury PurchaseOrderDetailsModal */}
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-ink-tertiary">Production order</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                title="Download Job Traveler PDF"
                aria-label="Download Job Traveler PDF"
                className="flex h-7 w-7 items-center justify-center rounded-full text-ink-tertiary hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 stroke-[1.6]" />
              </button>
              <DrawerCloseButton onClick={onClose} />
            </div>
          </div>

          {/* Mercury hero block */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                  {formatQuantity(receivedQty)}{' '}
                  <span className="text-ink-tertiary">/ {formatQuantity(orderedQty)}</span>
                  <span className="ml-1.5 text-[15px] text-ink-tertiary uppercase">
                    {effectiveOrder.unitOfMeasure}
                  </span>
                </h2>
                <span className="tabular-nums text-[13px] text-ink-tertiary shrink-0">
                  {effectiveOrder.orderNumber}
                </span>
              </div>
              <p className="text-[13.5px] text-ink-subtle">
                <span className="text-ink font-medium">{effectiveOrder.productName}</span>
                {' · '}BOM {effectiveOrder.bomCode}
                {effectiveOrder.bomRevision ? ` (${effectiveOrder.bomRevision})` : ''}
              </p>
            </div>

            {hasHeroActions && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {effectiveOrder.status === 'DRAFT' && onEdit && (
                  <Button variant="secondary" size="sm" onClick={() => onEdit(effectiveOrder)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit draft
                  </Button>
                )}
                {effectiveOrder.status === 'DRAFT' && onRelease && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onRelease(effectiveOrder.id)}
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Release order
                  </Button>
                )}
                {canCancelOrder && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onCancel!(effectiveOrder.id)}
                    className="text-destructive hover:bg-destructive-soft"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Cancel order
                  </Button>
                )}
                {effectiveOrder.status === 'DRAFT' && onDelete && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onDelete(effectiveOrder.id)}
                    className="text-destructive hover:bg-destructive-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete draft
                  </Button>
                )}
              </div>
            )}
          </div>

          {actionError && (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive-soft p-3 text-xs text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Single-view Mercury layout */}
          <div className="space-y-6">
            {/* Calm 4-col metric strip without colliding tooltips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-4 py-5 border-y border-hairline/60">
                <div>
                  <p className="text-[12px] text-ink-tertiary">Ordered</p>
                  <p className="mt-1.5 text-[22px] leading-none font-medium tabular-nums tracking-[-0.02em] text-ink">
                    {formatQuantity(orderedQty)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-tertiary uppercase">
                    {effectiveOrder.unitOfMeasure}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-ink-tertiary">Expected</p>
                  <p className="mt-1.5 text-[22px] leading-none font-medium tabular-nums tracking-[-0.02em] text-ink">
                    {formatQuantity(
                      effectiveOrder.expectedOutputQuantity ??
                        (orderedQty * (effectiveOrder.expectedYieldPercent ?? 100)) / 100
                    )}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-tertiary tabular-nums">
                    @ {formatQuantity(effectiveOrder.expectedYieldPercent ?? 100)}% yield
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-ink-tertiary">Received</p>
                  <p
                    className={cn(
                      'mt-1.5 text-[22px] leading-none font-medium tabular-nums tracking-[-0.02em]',
                      receivedQty > 0 ? 'text-success' : 'text-ink'
                    )}
                  >
                    {formatQuantity(receivedQty)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-tertiary tabular-nums">
                    Pending {formatQuantity(pendingQty)}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-ink-tertiary">Actual yield</p>
                  <p className="mt-1.5 text-[22px] leading-none font-medium tabular-nums tracking-[-0.02em] text-ink">
                    {formatQuantity(
                      effectiveOrder.actualYieldPercent ??
                        (orderedQty > 0 ? (receivedQty / orderedQty) * 100 : 0)
                    )}
                    %
                  </p>
                  <p className="mt-1.5 text-[11.5px] text-ink-tertiary">Output ratio</p>
                </div>
              </div>

              {/* Production Progress + compact inline quality readout */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="text-ink-subtle">Production progress</span>
                  <span className="font-medium text-ink tabular-nums">
                    {Math.round(progressPercent)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                  <div
                    className="h-full bg-success rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
                  />
                </div>
                {hasQualityCounts && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-[12px] tabular-nums">
                    <span className="text-ink-tertiary">
                      Accepted{' '}
                      <span className="font-medium text-success">
                        {formatQuantity(effectiveOrder.qualityAcceptedQuantity ?? 0)}
                      </span>
                    </span>
                    <span className="text-ink-tertiary">
                      Pending{' '}
                      <span
                        className={cn(
                          'font-medium',
                          (effectiveOrder.qualityPendingQuantity ?? 0) > 0
                            ? 'text-warning'
                            : 'text-ink'
                        )}
                      >
                        {formatQuantity(effectiveOrder.qualityPendingQuantity ?? 0)}
                      </span>
                    </span>
                    <span className="text-ink-tertiary">
                      Rejected{' '}
                      <span
                        className={cn(
                          'font-medium',
                          (effectiveOrder.qualityRejectedQuantity ?? 0) > 0
                            ? 'text-destructive'
                            : 'text-ink'
                        )}
                      >
                        {formatQuantity(effectiveOrder.qualityRejectedQuantity ?? 0)}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {effectiveOrder.status === 'IN_PROGRESS' && pendingQty <= 0 && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-success-soft px-4 py-3">
                  <div className="flex items-center gap-2 text-success">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="text-[12.5px] font-medium">All planned products received</span>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSubmittingAction}
                    onClick={handleCompleteProduction}
                  >
                    {isSubmittingAction ? 'Completing...' : 'Complete production'}
                  </Button>
                </div>
              )}

              {effectiveOrder.status === 'IN_PROGRESS' && pendingQty > 0 && receivedQty > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-warning-soft/70 px-4 py-3">
                  <div className="text-[12.5px]">
                    <p className="font-medium text-ink">Partial yield / short-close</p>
                    <p className="text-ink-subtle tabular-nums text-[12px]">
                      {formatQuantity(receivedQty)} received of {formatQuantity(orderedQty)} planned ({formatQuantity(pendingQty)} remaining)
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmittingAction}
                    onClick={() => setIsShortCloseModalOpen(true)}
                  >
                    Short-close MO
                  </Button>
                </div>
              )}

              {effectiveOrder.status === 'COMPLETED' && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-primary-soft px-4 py-3">
                  <div className="flex items-center gap-2.5 text-ink">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">Production completed</p>
                      <p className="text-[12px] text-ink-subtle">
                        Reconcile remaining materials to finalize order.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCloseModalOpen(true)}
                  >
                    Close order
                  </Button>
                </div>
              )}

              {effectiveOrder.status === 'CLOSED' && (
                <div className="rounded-lg bg-surface-2/80 px-4 py-3 space-y-1">
                  <div className="flex items-center gap-2 text-ink font-medium text-[12.5px]">
                    <CheckCircle2 className="h-4 w-4 text-ink-subtle shrink-0" />
                    <span>Order finalized &amp; closed</span>
                  </div>
                  <p className="text-ink-subtle text-[12px]">
                    Closed
                    {effectiveOrder.closedDate
                      ? ` on ${formatShortDate(effectiveOrder.closedDate)}`
                      : ''}
                    {effectiveOrder.closedBy ? ` by ${effectiveOrder.closedBy}` : ''}.
                  </p>
                  {effectiveOrder.closureNotes && (
                    <p className="text-[12px] italic text-ink-subtle pt-0.5">
                      &ldquo;{effectiveOrder.closureNotes}&rdquo;
                    </p>
                  )}
                </div>
              )}

              {/* Clean 2-col Mercury key-value fields — no nested boxes */}
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-hairline/60 pt-5 text-[13px]">
                <div>
                  <dt className="text-[12px] text-ink-tertiary">Source warehouse</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {effectiveOrder.sourceWarehouseName}
                    <span className="ml-1.5 text-[12px] tabular-nums text-ink-tertiary font-normal whitespace-nowrap">
                      {effectiveOrder.sourceWarehouseCode}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] text-ink-tertiary">Output warehouse</dt>
                  <dd className="mt-1 font-medium text-ink">
                    {effectiveOrder.finishedGoodsWarehouseName}
                    <span className="ml-1.5 text-[12px] tabular-nums text-ink-tertiary font-normal whitespace-nowrap">
                      {effectiveOrder.finishedGoodsWarehouseCode}
                    </span>
                  </dd>
                </div>
                {effectiveOrder.salesOrderNumber && (
                  <div>
                    <dt className="text-[12px] text-ink-tertiary">Linked sales order</dt>
                    <dd className="mt-1 font-medium text-primary tabular-nums">
                      {effectiveOrder.salesOrderNumber}
                    </dd>
                  </div>
                )}
              </dl>

              {hasCosting && (
                <div className="border-t border-hairline/60 pt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[12.5px] font-medium text-ink-subtle">
                      Job costing &amp; variance
                    </h3>
                    {effectiveOrder.shortClosed && (
                      <Badge variant="warning" size="sm">
                        Short-closed · Scrap {formatQuantity(effectiveOrder.scrapQuantity ?? 0)}{' '}
                        {effectiveOrder.unitOfMeasure}
                      </Badge>
                    )}
                  </div>
                  {effectiveOrder.scrapReason && (
                    <p className="text-xs text-ink-subtle">
                      Scrap reason: {effectiveOrder.scrapReason}
                    </p>
                  )}
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3.5 text-[13px]">
                    <div>
                      <dt className="text-[12px] text-ink-tertiary">Material (Pln / Act)</dt>
                      <dd className="mt-1 tabular-nums text-ink">
                        {formatMoney(effectiveOrder.plannedMaterialCost ?? 0, currency)} /{' '}
                        <span className="font-medium">
                          {formatMoney(effectiveOrder.actualMaterialCost ?? 0, currency)}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-ink-tertiary">Labor (Pln / Act)</dt>
                      <dd className="mt-1 tabular-nums text-ink">
                        {formatMoney(effectiveOrder.plannedLaborCost ?? 0, currency)} /{' '}
                        <span className="font-medium">
                          {formatMoney(effectiveOrder.actualLaborCost ?? 0, currency)}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-ink-tertiary">Overhead</dt>
                      <dd className="mt-1 font-medium tabular-nums text-ink">
                        {formatMoney(effectiveOrder.overheadCost ?? 0, currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-ink-tertiary">Actual total</dt>
                      <dd className="mt-1 font-medium tabular-nums text-ink">
                        {formatMoney(effectiveOrder.totalActualCost ?? 0, currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-ink-tertiary">Unit mfg cost</dt>
                      <dd className="mt-1 font-medium tabular-nums text-primary">
                        {formatMoney(effectiveOrder.unitManufacturedCost ?? 0, currency)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>

          <div className="border-t border-hairline/60 pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[12.5px] font-medium text-ink-subtle">Production receipts</h3>

                {effectiveOrder.status === 'IN_PROGRESS' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={pendingQty <= 0 || !hasPostedConsumption}
                    onClick={() => {
                      setEditingDraftReceipt(null)
                      setIsReceiptModalOpen(true)
                    }}
                    title={
                      !hasPostedConsumption
                        ? 'Consume materials before receiving finished goods.'
                        : pendingQty <= 0
                          ? 'All ordered quantity received.'
                          : 'Receive finished goods into inventory'
                    }
                  >
                    Receive finished goods
                  </Button>
                )}
              </div>

              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Reference</TH>
                    <TH>Date</TH>
                    <TH className="text-right">Quantity</TH>
                    <TH>Warehouse</TH>
                    <TH className="text-right">Status</TH>
                  </tr>
                </THead>
                <TBody>
                  {isLoadingReceipts ? (
                    <TR>
                      <TD colSpan={5} className="py-10 text-center text-xs text-ink-subtle">
                        <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-ink" />
                        Loading production receipts...
                      </TD>
                    </TR>
                  ) : receipts.length === 0 ? (
                    <TR>
                      <TD colSpan={5} className="py-10 text-center text-xs text-ink-subtle">
                        No production receipts recorded yet.
                      </TD>
                    </TR>
                  ) : (
                    receipts.map((pr) => (
                      <TR
                        key={pr.id}
                        clickable={pr.status === 'DRAFT'}
                        onClick={() => {
                          if (pr.status === 'DRAFT') {
                            setEditingDraftReceipt(pr)
                            setIsReceiptModalOpen(true)
                          }
                        }}
                      >
                        <TD className="whitespace-nowrap">
                          <span
                            className={cn(
                              pr.status === 'DRAFT' ? 'text-ref-link' : 'text-ref text-ink'
                            )}
                          >
                            {pr.receiptNumber}
                          </span>
                        </TD>
                        <TD className="text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                          {formatShortDate(pr.receiptDate)}
                        </TD>
                        <TD className="text-right text-xs tabular-nums font-medium text-ink whitespace-nowrap">
                          {formatQuantity(pr.receiptQuantity)}{' '}
                          <span className="uppercase text-ink-subtle">{pr.unitOfMeasure}</span>
                        </TD>
                        <TD className="text-xs text-ink-subtle truncate">
                          {pr.receivingWarehouseName}
                        </TD>
                        <TD className="text-right whitespace-nowrap">
                          {pr.status === 'POSTED' ? (
                            <Badge variant="success" size="sm">Posted</Badge>
                          ) : (
                            <Badge variant="warning" size="sm">Draft</Badge>
                          )}
                        </TD>
                      </TR>
                    ))
                  )}
                </TBody>
              </Table>
            </div>

          <div className="border-t border-hairline/60 pt-5 space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[12.5px] font-medium text-ink-subtle">Required materials</h3>

                  <div className="flex flex-wrap items-center gap-2">
                    {(effectiveOrder.status === 'RELEASED' ||
                      effectiveOrder.status === 'IN_PROGRESS') && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingDraftIssue(null)
                          setIsIssueModalOpen(true)
                        }}
                      >
                        Issue materials
                      </Button>
                    )}

                    {(effectiveOrder.status === 'IN_PROGRESS' ||
                      effectiveOrder.status === 'COMPLETED') && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={!hasRemainingMaterials}
                          onClick={() => {
                            setEditingDraftReturn(null)
                            setIsReturnModalOpen(true)
                          }}
                        >
                          Return materials
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={!hasRemainingMaterials}
                          onClick={() => {
                            setEditingDraftConsumption(null)
                            setIsConsumptionModalOpen(true)
                          }}
                        >
                          Record consumption
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <Table variant="list" bare>
                  <THead>
                    <tr>
                      <TH>Material</TH>
                      <TH className="text-right">Req / Issued</TH>
                      <TH className="text-right">Available</TH>
                      <TH className="text-right">Remaining</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {displayItems.length === 0 ? (
                      <TR>
                        <TD colSpan={4} className="py-10 text-center text-xs text-ink-subtle">
                          No materials required for this production order
                        </TD>
                      </TR>
                    ) : (
                      displayItems.map((it) => (
                        <TR key={it.materialId}>
                          <TD>
                            <p className="text-[13.5px] font-medium text-ink truncate">
                              {it.materialName}
                            </p>
                            <p className="text-xs text-ref text-ink-tertiary">
                              {it.materialCode}
                            </p>
                          </TD>
                          <TD className="text-right text-xs tabular-nums whitespace-nowrap">
                            <span className="text-ink-subtle">
                              {formatQuantity(it.requiredQuantity)}
                            </span>
                            <span className="text-ink-tertiary"> / </span>
                            <span className="font-medium text-ink">
                              {formatQuantity(it.issuedQuantity)}
                            </span>
                          </TD>
                          <TD className="text-right text-xs tabular-nums whitespace-nowrap">
                            <span className="font-medium text-ink">
                              {formatQuantity(it.availableQuantity ?? it.onHandQuantity ?? 0)}
                            </span>
                            <span className="block text-[11px] text-ink-tertiary">
                              On hand {formatQuantity(it.physicalOnHandQuantity ?? it.onHandQuantity ?? 0)} · Res {formatQuantity(it.reservedQuantity ?? 0)}
                            </span>
                          </TD>
                          <TD className="text-right text-xs tabular-nums font-medium whitespace-nowrap">
                            <span className={it.remainingQuantity > 0 ? 'text-warning' : 'text-ink'}>
                              {formatQuantity(it.remainingQuantity)}
                            </span>
                          </TD>
                        </TR>
                      ))
                    )}
                  </TBody>
                </Table>
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[12.5px] font-medium text-ink-subtle">
                    Material transaction history
                  </h3>
                  {transactions.length > 0 && (
                    <span className="text-xs text-ink-tertiary tabular-nums">
                      {transactions.length}{' '}
                      {transactions.length === 1 ? 'transaction' : 'transactions'}
                    </span>
                  )}
                </div>

                {isLoadingTransactions ? (
                  <div className="py-8 text-center text-xs text-ink-subtle">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                    Loading transaction history...
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Package className="h-6 w-6 text-ink-tertiary mb-2 stroke-[1.5]" />
                    <p className="text-xs text-ink-subtle">
                      No material transactions recorded yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-hairline/60 border-y border-hairline/60">
                    {transactions.map((tx) => {
                      const isDraft = tx.status === 'DRAFT'
                      return (
                        <div
                          key={`${tx.transactionType}-${tx.id}`}
                          onClick={isDraft ? () => handleTransactionClick(tx) : undefined}
                          className={cn(
                            'flex items-center justify-between py-2.5',
                            isDraft && 'hover:bg-surface-2/60 transition-colors cursor-pointer'
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <FileText className="h-4 w-4 text-ink-tertiary shrink-0" />
                            <div className="min-w-0">
                              <p
                                className={cn(
                                  'tabular-nums text-[13.5px] font-medium',
                                  isDraft ? 'text-ref-link' : 'text-ink'
                                )}
                              >
                                {tx.referenceNumber}
                              </p>
                              <p className="text-xs text-ink-subtle">
                                {tx.transactionTypeLabel} ·{' '}
                                {formatShortDate(tx.transactionDate)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant={tx.status === 'POSTED' ? 'success' : 'warning'} size="sm">
                              {tx.status === 'POSTED' ? 'Posted' : 'Draft'}
                            </Badge>
                            {isDraft && (
                              <ChevronRight className="h-4 w-4 text-ink-tertiary" />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

          {hasOperations && (
            <div className="border-t border-hairline/60 pt-5 space-y-2.5">
              <h3 className="text-[12.5px] font-medium text-ink-subtle">Routing operations</h3>
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Operation</TH>
                    <TH>Work center</TH>
                    <TH className="text-right">Std / Actual</TH>
                    <TH>Status</TH>
                    <TH aria-label="Actions" />
                  </tr>
                </THead>
                <TBody>
                  {effectiveOrder.operations!.map((op) => {
                    const canRunOps =
                      effectiveOrder.status === 'RELEASED' ||
                      effectiveOrder.status === 'IN_PROGRESS'
                    const opBadge: BadgeVariant =
                      op.status === 'COMPLETED'
                        ? 'success'
                        : op.status === 'IN_PROGRESS'
                        ? 'info'
                        : op.status === 'PAUSED'
                        ? 'warning'
                        : 'neutral'
                    const opLabel =
                      op.status === 'COMPLETED'
                        ? 'Completed'
                        : op.status === 'IN_PROGRESS'
                        ? 'Running'
                        : op.status === 'PAUSED'
                        ? 'Paused'
                        : 'Pending'
                    const loggedTotal =
                      op.status === 'COMPLETED'
                        ? Number(op.actualMinutes ?? op.standardMinutes ?? 0) + Number(op.setupMinutes ?? 0)
                        : Number(op.accumulatedMinutes ?? 0)

                    return (
                      <TR key={op.id}>
                        <TD className="text-ink">
                          <span className="text-xs tabular-nums text-ink-tertiary mr-2">
                            {op.sequenceNo}.
                          </span>
                          <span>{op.operationName}</span>
                          {op.ipqcRequired && (
                            <Badge
                              variant={
                                op.latestIpqcDisposition === 'PASSED'
                                  ? 'success'
                                  : op.latestIpqcDisposition === 'FAILED'
                                  ? 'destructive'
                                  : op.latestIpqcDisposition === 'REWORK' || op.latestIpqcDisposition === 'NCR_RAISED'
                                  ? 'warning'
                                  : 'neutral'
                              }
                              size="sm"
                              className="ml-2"
                            >
                              {op.latestIpqcDisposition ? `IPQC ${op.latestIpqcDisposition}` : 'IPQC req'}
                            </Badge>
                          )}
                          {(op.operatorName || Number(op.scrapQty ?? 0) > 0) && (
                            <span className="block text-[11.5px] text-ink-tertiary">
                              {op.operatorName ? `Op: ${op.operatorName}` : ''}
                              {Number(op.scrapQty ?? 0) > 0
                                ? `${op.operatorName ? ' · ' : ''}Scrap: ${formatQuantity(op.scrapQty!)}`
                                : ''}
                            </span>
                          )}
                        </TD>
                        <TD>
                          <span className="text-ink">{op.workCenterName}</span>
                          {op.workCenterCode && (
                            <span className="block text-xs text-ref text-ink-tertiary tabular-nums">
                              {op.workCenterCode}
                            </span>
                          )}
                        </TD>
                        <TD className="text-right tabular-nums text-xs text-ink">
                          <span>{formatQuantity(op.standardMinutes)}m</span>
                          {loggedTotal > 0 && (
                            <span className="block text-ink-tertiary">
                              Act: {formatQuantity(loggedTotal)}m
                            </span>
                          )}
                        </TD>
                        <TD>
                          <Badge variant={opBadge} size="sm">
                            {opLabel}
                          </Badge>
                        </TD>
                        <TD className="text-right whitespace-nowrap">
                          {op.status !== 'COMPLETED' && canRunOps && (
                            <div className="inline-flex items-center gap-1">
                              {(op.status === 'PENDING' || op.status === 'PAUSED') && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      const updated =
                                        await manufacturingService.startProductionOrderOperation(
                                          effectiveOrder.id,
                                          op.id
                                        )
                                      setCurrentOrder(updated)
                                      onOrderUpdated?.()
                                      toast.success(op.status === 'PAUSED' ? 'Operation resumed' : 'Operation started')
                                    } catch (err: unknown) {
                                      toast.error(err instanceof Error ? err.message : 'Failed to start operation')
                                    }
                                  }}
                                >
                                  <Play className="h-3 w-3" />
                                  {op.status === 'PAUSED' ? 'Resume' : 'Start'}
                                </Button>
                              )}
                              {op.status === 'IN_PROGRESS' && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      const updated =
                                        await manufacturingService.pauseProductionOrderOperation(
                                          effectiveOrder.id,
                                          op.id
                                        )
                                      setCurrentOrder(updated)
                                      onOrderUpdated?.()
                                      toast.success('Operation paused')
                                    } catch (err: unknown) {
                                      toast.error(err instanceof Error ? err.message : 'Failed to pause operation')
                                    }
                                  }}
                                >
                                  <Pause className="h-3 w-3" />
                                  Pause
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setIpqcOpId(ipqcOpId === op.id ? null : op.id)
                                  setCompletingOpId(null)
                                  const qtyStr = String(effectiveOrder.productionQuantity ?? 1)
                                  setIpqcSample(qtyStr)
                                  setIpqcPassed(qtyStr)
                                  setIpqcFailed('0')
                                  setIpqcDisposition('PASSED')
                                  setIpqcMeasured('')
                                  setIpqcNotes('')
                                }}
                              >
                                IPQC
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setCompletingOpId(completingOpId === op.id ? null : op.id)
                                  setIpqcOpId(null)
                                  setOpSetupMins(String(op.setupMinutes ?? 0))
                                  setOpActualMins(
                                    String(
                                      op.accumulatedMinutes && op.accumulatedMinutes > 0
                                        ? op.accumulatedMinutes
                                        : op.standardMinutes
                                    )
                                  )
                                  setOpScrapQty('0')
                                  setOpOperatorName(op.operatorName || '')
                                }}
                              >
                                Complete
                              </Button>
                            </div>
                          )}
                        </TD>
                      </TR>
                    )
                  })}
                </TBody>
              </Table>

              {ipqcOpId !== null && (
                <div className="rounded-lg border border-hairline bg-surface-2/60 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-ink">
                    <span>
                      Record In-Process QC (
                      {effectiveOrder.operations?.find((o) => o.id === ipqcOpId)?.operationName})
                    </span>
                    <button
                      type="button"
                      onClick={() => setIpqcOpId(null)}
                      className="text-ink-tertiary hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Select
                      dense
                      label="Disposition"
                      value={ipqcDisposition}
                      onChange={(v) => setIpqcDisposition(v as IpqcDisposition)}
                      options={[
                        { value: 'PASSED', label: 'PASSED' },
                        { value: 'REWORK', label: 'REWORK' },
                        { value: 'FAILED', label: 'FAILED' },
                      ]}
                    />
                    <Input
                      dense
                      label="Inspected qty"
                      type="number"
                      min="0"
                      step="0.001"
                      value={ipqcSample}
                      onChange={(e) => setIpqcSample(e.target.value)}
                    />
                    <Input
                      dense
                      label="Passed qty"
                      type="number"
                      min="0"
                      step="0.001"
                      value={ipqcPassed}
                      onChange={(e) => setIpqcPassed(e.target.value)}
                    />
                    <Input
                      dense
                      label="Failed qty"
                      type="number"
                      min="0"
                      step="0.001"
                      value={ipqcFailed}
                      onChange={(e) => setIpqcFailed(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      dense
                      label="Measured values"
                      value={ipqcMeasured}
                      onChange={(e) => setIpqcMeasured(e.target.value)}
                      placeholder="e.g. Bore 24.98mm, hardness 58 HRC"
                    />
                    <Input
                      dense
                      label="Notes"
                      value={ipqcNotes}
                      onChange={(e) => setIpqcNotes(e.target.value)}
                      placeholder="Operator / inspector remarks"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    {(ipqcDisposition === 'FAILED' || ipqcDisposition === 'REWORK') && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        isLoading={isSavingIpqc}
                        onClick={async () => {
                          setIsSavingIpqc(true)
                          try {
                            const rec = await qualityService.recordIpqc({
                              productionOrderId: effectiveOrder.id,
                              operationId: ipqcOpId,
                              sampleSize: Number(ipqcSample || 0),
                              inspectedQty: Number(ipqcSample || 0),
                              passedQty: Number(ipqcPassed || 0),
                              failedQty: Number(ipqcFailed || 0),
                              disposition: ipqcDisposition,
                              measuredValues: ipqcMeasured.trim() || undefined,
                              notes: ipqcNotes.trim() || undefined,
                            })
                            await qualityService.createNcr({
                              sourceType: 'IPQC',
                              sourceId: rec.id,
                              sourceRefNumber: rec.inspectionNumber,
                              itemId: effectiveOrder.productId,
                              defectQty: Number(ipqcFailed || 1),
                              severity: ipqcDisposition === 'FAILED' ? 'MAJOR' : 'MINOR',
                              defectDescription: ipqcNotes.trim() || ipqcMeasured.trim() || `IPQC ${ipqcDisposition} on ${rec.operationName}`,
                            })
                            const refreshed = await manufacturingService.getProductionOrderById(effectiveOrder.id)
                            setCurrentOrder(refreshed)
                            onOrderUpdated?.()
                            setIpqcOpId(null)
                            toast.success('IPQC saved & NCR raised')
                          } catch (err: unknown) {
                            toast.error(err instanceof Error ? err.message : 'Failed to save IPQC & NCR')
                          } finally {
                            setIsSavingIpqc(false)
                          }
                        }}
                      >
                        Save & raise NCR
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={isSavingIpqc}
                      onClick={async () => {
                        setIsSavingIpqc(true)
                        try {
                          await qualityService.recordIpqc({
                            productionOrderId: effectiveOrder.id,
                            operationId: ipqcOpId,
                            sampleSize: Number(ipqcSample || 0),
                            inspectedQty: Number(ipqcSample || 0),
                            passedQty: Number(ipqcPassed || 0),
                            failedQty: Number(ipqcFailed || 0),
                            disposition: ipqcDisposition,
                            measuredValues: ipqcMeasured.trim() || undefined,
                            notes: ipqcNotes.trim() || undefined,
                          })
                          const refreshed = await manufacturingService.getProductionOrderById(effectiveOrder.id)
                          setCurrentOrder(refreshed)
                          onOrderUpdated?.()
                          setIpqcOpId(null)
                          toast.success('IPQC check recorded')
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : 'Failed to record IPQC')
                        } finally {
                          setIsSavingIpqc(false)
                        }
                      }}
                    >
                      Save IPQC
                    </Button>
                  </div>
                </div>
              )}

              {completingOpId !== null && (
                <div className="rounded-lg border border-hairline bg-surface-2/60 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-ink">
                    <span>
                      Log completion metrics (
                      {effectiveOrder.operations?.find((o) => o.id === completingOpId)?.operationName})
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompletingOpId(null)}
                      className="text-ink-tertiary hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Input
                      dense
                      label="Setup min"
                      type="number"
                      min="0"
                      step="0.5"
                      value={opSetupMins}
                      onChange={(e) => setOpSetupMins(e.target.value)}
                    />
                    <Input
                      dense
                      label="Actual min"
                      type="number"
                      min="0"
                      step="0.5"
                      value={opActualMins}
                      onChange={(e) => setOpActualMins(e.target.value)}
                    />
                    <Input
                      dense
                      label="Scrap qty"
                      type="number"
                      min="0"
                      step="0.001"
                      value={opScrapQty}
                      onChange={(e) => setOpScrapQty(e.target.value)}
                    />
                    <Input
                      dense
                      label="Operator"
                      value={opOperatorName}
                      onChange={(e) => setOpOperatorName(e.target.value)}
                      placeholder="Operator name"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        try {
                          const updated = await manufacturingService.completeProductionOrderOperation(
                            effectiveOrder.id,
                            completingOpId,
                            {
                              setupMinutes: opSetupMins !== '' ? Number(opSetupMins) : 0,
                              actualMinutes: opActualMins !== '' ? Number(opActualMins) : undefined,
                              scrapQty: opScrapQty !== '' ? Number(opScrapQty) : 0,
                              operatorName: opOperatorName.trim() || undefined,
                            }
                          )
                          setCurrentOrder(updated)
                          setCompletingOpId(null)
                          onOrderUpdated?.()
                          toast.success('Operation completed & job cost updated')
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : 'Failed to complete')
                        }
                      }}
                    >
                      Save &amp; Complete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section: Engineering Drawings & Traveler Specs (MO + Item + BOM + Routing) */}
          <div className="border-t border-hairline/60 pt-5">
            <DocumentAttachmentsPanel
              entityType="PRODUCTION_ORDER"
              entityId={effectiveOrder.id}
              drawingMode
              title="Engineering drawings & traveler specs"
              customFetch={() => documentService.listProductionOrderDrawings(effectiveOrder.id)}
            />
          </div>
        </div>
      </Drawer>

      <CreateMaterialIssueModal
        isOpen={isIssueModalOpen}
        order={effectiveOrder}
        availability={availability}
        initialDraft={editingDraftIssue}
        onClose={() => {
          setIsIssueModalOpen(false)
          setEditingDraftIssue(null)
        }}
        onSuccess={() => {
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />

      <RecordMaterialConsumptionModal
        isOpen={isConsumptionModalOpen}
        order={effectiveOrder}
        initialDraft={editingDraftConsumption}
        onClose={() => {
          setIsConsumptionModalOpen(false)
          setEditingDraftConsumption(null)
        }}
        onSuccess={() => {
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />

      <ReturnMaterialsModal
        isOpen={isReturnModalOpen}
        order={effectiveOrder}
        initialDraft={editingDraftReturn}
        onClose={() => {
          setIsReturnModalOpen(false)
          setEditingDraftReturn(null)
        }}
        onSuccess={() => {
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />

      <ReceiveFinishedGoodsModal
        isOpen={isReceiptModalOpen}
        order={effectiveOrder}
        initialDraft={editingDraftReceipt}
        hasPostedConsumption={hasPostedConsumption}
        onClose={() => {
          setIsReceiptModalOpen(false)
          setEditingDraftReceipt(null)
        }}
        onSuccess={() => {
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />

      <CloseProductionOrderModal
        isOpen={isCloseModalOpen}
        order={effectiveOrder}
        onClose={() => setIsCloseModalOpen(false)}
        onSuccess={() => {
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />

      <ShortCloseModal
        isOpen={isShortCloseModalOpen}
        order={effectiveOrder}
        onClose={() => setIsShortCloseModalOpen(false)}
        onSuccess={(updated) => {
          setCurrentOrder(updated)
          reloadAll(effectiveOrder.id)
          onOrderUpdated?.()
        }}
      />
    </>
  )
}

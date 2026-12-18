import { useEffect, useState } from 'react'
import {
  Ban,
  Calculator,
  Copy,
  Pencil,
  Trash2,
  PackageCheck,
} from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { DocumentAttachmentsPanel } from '../../components/ui/DocumentAttachmentsPanel'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { formatQuantity, formatShortDate } from '../../lib/format'
import { manufacturingService } from '../../services/manufacturingService'
import type { Bom, BomStatus } from '../../types/manufacturing'

const STATUS_BADGE: Record<BomStatus, { variant: BadgeVariant; label: string }> = {
  ACTIVE: { variant: 'success', label: 'Active' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  INACTIVE: { variant: 'neutral', label: 'Inactive' },
}

export interface BomDetailsModalProps {
  isOpen: boolean
  bom: Bom | null
  onClose: () => void
  onEdit?: (bom: Bom) => void
  onActivate?: (id: number) => Promise<void>
  onDeactivate?: (id: number) => Promise<void>
  onDelete?: (id: number) => Promise<void>
  onCloneRevision?: (bom: Bom) => Promise<void>
  onSelectRevision?: (bom: Bom) => void
}

export function BomDetailsModal({
  isOpen,
  bom,
  onClose,
  onEdit,
  onActivate,
  onDeactivate,
  onDelete,
  onCloneRevision,
  onSelectRevision,
}: BomDetailsModalProps) {
  const [plannedQty, setPlannedQty] = useState<string | number>(bom ? bom.outputQuantity : 1)
  const [revisions, setRevisions] = useState<Bom[]>([])

  useEffect(() => {
    if (!bom) return
    const timer = setTimeout(() => {
      setPlannedQty(bom.outputQuantity)
    }, 0)
    return () => clearTimeout(timer)
  }, [bom])

  useEffect(() => {
    if (!isOpen || !bom) return
    let active = true
    manufacturingService
      .getBomRevisionsForProduct(bom.productId)
      .then((list) => {
        if (active) setRevisions(list)
      })
      .catch(() => {
        if (active) setRevisions([])
      })
    return () => {
      active = false
    }
  }, [isOpen, bom?.id, bom?.productId])

  if (!isOpen || !bom) return null

  const badge = STATUS_BADGE[bom.status] ?? { variant: 'neutral', label: bom.status }
  const parsedPlanned =
    typeof plannedQty === 'number' ? plannedQty : parseFloat(plannedQty) || 0
  const effectivePlannedQty = parsedPlanned > 0 ? parsedPlanned : 0
  const outputQty = bom.outputQuantity > 0 ? bom.outputQuantity : 1

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink-tertiary">Bill of materials</span>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[22px] font-normal tracking-tight text-ink tabular-nums">
                {bom.bomCode}
              </h2>
              <Badge variant="neutral" size="sm">
                {bom.revision || 'Rev A'}
              </Badge>
              <Badge variant={badge.variant} size="sm">
                {badge.label}
              </Badge>
              {bom.defaultBom && bom.status === 'ACTIVE' && (
                <Badge variant="info" size="sm">
                  Default
                </Badge>
              )}
            </div>

            {revisions.length > 1 && onSelectRevision && (
              <Select
                dense
                value={String(bom.id)}
                options={revisions.map((r) => ({
                  value: String(r.id),
                  label: `${r.revision || 'Rev A'} · ${r.bomCode} (${r.status})`,
                }))}
                onChange={(val) => {
                  const found = revisions.find((r) => String(r.id) === val)
                  if (found) onSelectRevision(found)
                }}
                className="w-56"
              />
            )}
          </div>
          <p className="text-sm text-ink-subtle">
            <span className="font-medium text-ink">{bom.productName}</span>
            <span className="ml-1.5 text-xs text-ref text-ink-tertiary">{bom.productCode}</span>
            {(bom.effectiveFrom || bom.effectiveTo) && (
              <span className="ml-2 text-xs text-ink-tertiary tabular-nums">
                · Effective {bom.effectiveFrom ? formatShortDate(bom.effectiveFrom) : 'start'} →{' '}
                {bom.effectiveTo ? formatShortDate(bom.effectiveTo) : 'ongoing'}
              </span>
            )}
          </p>

          {(bom.status === 'DRAFT' || bom.status === 'INACTIVE' || bom.status === 'ACTIVE') && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {bom.status === 'DRAFT' && onEdit && (
                <Button variant="secondary" size="sm" onClick={() => onEdit(bom)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit draft
                </Button>
              )}
              {onCloneRevision && (
                <Button variant="secondary" size="sm" onClick={() => onCloneRevision(bom)}>
                  <Copy className="h-3.5 w-3.5" />
                  Clone new revision
                </Button>
              )}
              {(bom.status === 'DRAFT' || bom.status === 'INACTIVE') && onActivate && (
                <Button variant="primary" size="sm" onClick={() => onActivate(bom.id)}>
                  <PackageCheck className="h-3.5 w-3.5" />
                  {bom.status === 'DRAFT' ? 'Activate BOM' : 'Reactivate BOM'}
                </Button>
              )}
              {bom.status === 'ACTIVE' && onDeactivate && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onDeactivate(bom.id)}
                  className="text-destructive hover:bg-destructive-soft"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Deactivate
                </Button>
              )}
              {bom.status === 'DRAFT' && onDelete && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onDelete(bom.id)}
                  className="text-destructive hover:bg-destructive-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete draft
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="divide-y divide-hairline/60 border-y border-hairline/60 text-[13px]">
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Output batch</span>
            <span className="font-medium text-ink tabular-nums">
              {formatQuantity(bom.outputQuantity)}{' '}
              <span className="uppercase">{bom.unitOfMeasure}</span>
              {' · '}
              {formatQuantity(bom.expectedYieldPercent ?? 100)}% yield
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Components</span>
            <span className="font-medium text-ink tabular-nums">
              {bom.totalComponents} {bom.totalComponents === 1 ? 'material' : 'materials'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 gap-4">
            <span className="text-ink-subtle">Created date</span>
            <span className="text-ink tabular-nums">{formatShortDate(bom.createdAt)}</span>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-3.5 w-3.5 text-ink-tertiary" />
              <span className="text-[12.5px] font-medium text-ink-subtle">
                Components &amp; batch calculator ({bom.items.length})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-subtle whitespace-nowrap">
                Planned batch:
              </span>
              <Input
                dense
                type="number"
                min="0.0001"
                step="any"
                value={plannedQty}
                onChange={(e) => {
                  const val = e.target.value
                  if (val !== '' && Number(val) < 0) return
                  setPlannedQty(val)
                }}
                aria-label="Planned batch quantity"
                className="w-24 [&_input]:text-right [&_input]:tabular-nums"
              />
              <span className="text-xs font-medium uppercase text-ink-subtle">
                {bom.unitOfMeasure}
              </span>
            </div>
          </div>

          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Material</TH>
                <TH className="text-right">Per batch</TH>
                <TH className="text-right">Required qty</TH>
                <TH className="pl-4">UOM</TH>
              </tr>
            </THead>
            <TBody>
              {bom.items.map((it) => {
                const requiredQty = (effectivePlannedQty / outputQty) * it.quantity
                return (
                  <TR key={it.id}>
                    <TD>
                      <p className="text-[13.5px] font-medium text-ink truncate">
                        {it.materialName}
                      </p>
                      <p className="text-xs text-ref text-ink-tertiary">
                        {it.materialCode}
                      </p>
                    </TD>
                    <TD className="text-right text-xs tabular-nums text-ink-subtle whitespace-nowrap">
                      {formatQuantity(it.quantity)}
                    </TD>
                    <TD className="text-right text-xs tabular-nums font-medium text-ink whitespace-nowrap">
                      {formatQuantity(requiredQty)}
                    </TD>
                    <TD className="pl-4 text-xs text-ink-subtle uppercase whitespace-nowrap">
                      {it.unitOfMeasure}
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </div>

        {bom.notes && (
          <div className="space-y-1 pt-2 border-t border-hairline/60">
            <span className="text-[12px] text-ink-tertiary">Manufacturing notes</span>
            <p className="text-[13px] text-ink whitespace-pre-wrap">{bom.notes}</p>
          </div>
        )}

        <DocumentAttachmentsPanel
          entityType="BOM"
          entityId={bom.id}
          drawingMode
          title="BOM drawings & work instructions"
        />
      </div>
    </Drawer>
  )
}

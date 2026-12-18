import { useEffect, useState, type FormEvent } from 'react'
import { PackageMinus } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { BinSelect, useWarehouseBins } from '../../components/ui/BinSelect'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { SerialNumbersInput } from '../../components/ui/SerialNumbersInput'
import { Table, TBody, TD, TH, THead, TR } from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney, formatQuantity } from '../../lib/format'
import { isModuleAccessible } from '../../lib/moduleAccess'
import { maintenanceService } from '../../services/maintenanceService'
import { masterDataService } from '../../services/masterDataService'
import type { MaintenanceWorkOrder, MaintenanceWorkOrderSpare } from '../../types/maintenance'
import type { Item, Warehouse } from '../../types/masterData'

function IssueSpareForm({ orderId, disabled, requireLot, onIssued, onClose }: {
  orderId: number
  disabled: boolean
  requireLot: boolean
  onIssued: (spare: MaintenanceWorkOrderSpare) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [item, setItem] = useState<Item | null>(null)
  const [warehouseId, setWarehouseId] = useState<number | null>(null)
  const [binId, setBinId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState('')
  const [lotCode, setLotCode] = useState('')
  const [serialNumbers, setSerialNumbers] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [itemError, setItemError] = useState('')
  const [warehouseError, setWarehouseError] = useState('')
  const [issueError, setIssueError] = useState('')
  const [requestId] = useState(() => crypto.randomUUID())
  const bins = useWarehouseBins(warehouseId)
  const serialTracked = item?.trackingMode === 'SERIAL'
  const lotRequired = !serialTracked && (requireLot || item?.trackingMode === 'LOT')

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      masterDataService.getItems({ active: true, search: query, size: 30 }).then(response => {
        if (!cancelled) setItems(response.content)
      }).catch(error => {
        if (!cancelled) setItemError(error instanceof Error ? error.message : 'Could not load spare items.')
      })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const options: Warehouse[] = []
      let page = 0
      while (!cancelled) {
        const response = await masterDataService.getWarehouses({ active: true, size: 100, page })
        options.push(...response.content)
        if (response.last) {
          if (!cancelled) setWarehouses(options)
          return
        }
        page += 1
      }
    }
    void load().catch(error => {
      if (!cancelled) setWarehouseError(error instanceof Error ? error.message : 'Could not load warehouses.')
    })
    return () => { cancelled = true }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || disabled || !item || !warehouseId) return
    setSubmitting(true)
    setIssueError('')
    try {
      const spare = await maintenanceService.issueSpare(orderId, {
        requestId, itemId: item.id, warehouseId, binId, quantity: Number(quantity),
        lotCode: lotCode.trim() || undefined, serialNumbers: serialTracked ? serialNumbers : undefined,
      })
      onIssued(spare)
    } catch (error) {
      setIssueError(error instanceof Error ? error.message : 'Could not issue the spare part.')
      setSubmitting(false)
    }
  }

  const busy = submitting || disabled
  const visibleItems = item && !items.some(option => option.id === item.id) ? [item, ...items] : items
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-hairline bg-surface-1 p-4">
      {issueError && <Alert variant="destructive">{issueError}</Alert>}
      <Input label="Search spare items" value={query} disabled={busy} onChange={event => {
        setItemError('')
        setQuery(event.target.value)
      }} />
      <Select label="Spare item" value={item?.id} disabled={busy} error={itemError}
        options={visibleItems.map(option => ({ value: option.id, label: option.name, meta: option.itemCode }))}
        onChange={value => {
          setItem(visibleItems.find(option => option.id === Number(value)) ?? null)
          setSerialNumbers([])
          setLotCode('')
        }} />
      <Select label="Warehouse" value={warehouseId ?? undefined} disabled={busy} error={warehouseError}
        options={warehouses.map(warehouse => ({ value: warehouse.id, label: warehouse.name, meta: warehouse.warehouseCode }))}
        onChange={value => {
          setWarehouseId(Number(value))
          setBinId(null)
          setSerialNumbers([])
          setLotCode('')
        }} />
      <BinSelect bins={bins.filter(bin => bin.warehouseId === warehouseId)} value={binId} onChange={setBinId} disabled={busy} />
      <Input label={item ? `Quantity (${item.unitOfMeasure})` : 'Quantity'} type="number"
        min={serialTracked ? '1' : '0.001'} step={serialTracked ? '1' : '0.001'} max="999999999.999"
        value={quantity} required disabled={busy} onChange={event => setQuantity(event.target.value)} />
      {item && !serialTracked && (
        <Input label="Lot or batch" value={lotCode} maxLength={60} disabled={busy} required={lotRequired}
          onChange={event => setLotCode(event.target.value)} />
      )}
      {item && serialTracked && warehouseId && (
        <SerialNumbersInput key={`${item.id}-${warehouseId}`} itemId={item.id} warehouseId={warehouseId}
          expectedCount={Number(quantity)} value={serialNumbers} onChange={setSerialNumbers} mode="PICK_AVAILABLE" />
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" size="sm" disabled={busy || !item || !warehouseId || (serialTracked && serialNumbers.length !== Number(quantity))}>
          {submitting ? 'Issuing…' : 'Issue spare'}
        </Button>
      </div>
    </form>
  )
}

export function MaintenanceSparesPanel({ workOrder, disabled, onIssued }: {
  workOrder: MaintenanceWorkOrder
  disabled: boolean
  onIssued: () => void
}) {
  const { user, orgConfig, organization } = useAuth()
  const [spares, setSpares] = useState<MaintenanceWorkOrderSpare[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const allowed = workOrder.status === 'IN_PROGRESS' && isModuleAccessible(user, orgConfig, 'INVENTORY')
  const currency = organization?.baseCurrency

  useEffect(() => {
    let cancelled = false
    maintenanceService.getWorkOrderSpares(workOrder.id).then(data => {
      if (!cancelled) setSpares(data)
    }).catch(error => {
      if (!cancelled) setError(error instanceof Error ? error.message : 'Could not load spares.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [workOrder.id])

  function recordIssued(spare: MaintenanceWorkOrderSpare) {
    setSpares(previous => [...previous.filter(row => row.id !== spare.id), spare])
    setFormOpen(false)
    onIssued()
  }

  return (
    <section className="space-y-3 border-t border-hairline/60 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">Spares and maintenance costs</h3>
        {allowed && !formOpen && (
          <Button type="button" variant="secondary" size="sm" disabled={disabled || loading} onClick={() => setFormOpen(true)}>
            <PackageMinus className="h-3.5 w-3.5" /> Issue spares
          </Button>
        )}
      </div>
      <dl className="divide-y divide-hairline/60 text-[13px]">
        <div className="flex justify-between gap-4 py-2">
          <dt className="text-ink-subtle">Spares cost</dt>
          <dd className="tabular-nums">{formatMoney(workOrder.sparesCost, currency)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-2">
          <dt className="font-medium">Total maintenance cost</dt>
          <dd className="font-medium tabular-nums">{formatMoney(workOrder.totalMaintenanceCost, currency)}</dd>
        </div>
      </dl>
      {formOpen && allowed && (
        <IssueSpareForm orderId={workOrder.id} disabled={disabled}
          requireLot={orgConfig?.flowPolicies?.lotTracking === 'REQUIRED'} onIssued={recordIssued}
          onClose={() => setFormOpen(false)} />
      )}
      {error ? <Alert variant="destructive">{error}</Alert> : loading ? (
        <p className="text-xs text-ink-subtle">Loading issued spares…</p>
      ) : spares.length > 0 ? (
        <Table variant="list" bare>
          <THead><TR><TH>Spare part</TH><TH>Quantity</TH><TH>Total cost</TH></TR></THead>
          <TBody>
            {spares.map(spare => (
              <TR key={spare.id}>
                <TD>
                  <div className="font-medium">{spare.itemName}</div>
                  <div className="text-xs text-ink-subtle">
                    {[spare.itemCode, spare.warehouseName, spare.binCode, spare.lotCode].filter(Boolean).join(' · ')}
                  </div>
                  {spare.serialNumbers.length > 0 && <div className="text-xs text-ink-subtle">{spare.serialNumbers.join(', ')}</div>}
                </TD>
                <TD className="tabular-nums">{formatQuantity(spare.quantity)} {spare.unitOfMeasure}</TD>
                <TD className="tabular-nums">{formatMoney(spare.totalCost, currency)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : <p className="text-xs text-ink-subtle">No spares issued.</p>}
    </section>
  )
}

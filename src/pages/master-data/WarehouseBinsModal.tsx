import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Power } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Table, TBody, TD, TH, THead, TR, TableEmptyState } from '../../components/ui/Table'
import { formatQuantity } from '../../lib/format'
import { toast } from '../../lib/feedback'
import { warehouseBinService } from '../../services/warehouseBinService'
import type { Warehouse } from '../../types/masterData'
import type { BinStockBalance, WarehouseBin } from '../../types/warehouseBins'

export interface WarehouseBinsModalProps {
  isOpen: boolean
  warehouse: Warehouse | null
  onClose: () => void
}

export function WarehouseBinsModal({ isOpen, warehouse, onClose }: WarehouseBinsModalProps) {
  const [tab, setTab] = useState<'bins' | 'balances'>('bins')
  const [bins, setBins] = useState<WarehouseBin[]>([])
  const [balances, setBalances] = useState<BinStockBalance[]>([])
  const [zone, setZone] = useState('')
  const [rack, setRack] = useState('')
  const [binCode, setBinCode] = useState('')
  const [description, setDescription] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    if (!warehouse) return
    setIsLoading(true)
    setError(null)
    try {
      const [binList, balanceList] = await Promise.all([
        warehouseBinService.listBins(warehouse.id, false),
        warehouseBinService.getBinBalances({ warehouseId: warehouse.id }),
      ])
      setBins(binList)
      setBalances(balanceList)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load warehouse bins')
    } finally {
      setIsLoading(false)
    }
  }, [warehouse])

  useEffect(() => {
    if (!isOpen || !warehouse) return
    setTab('bins')
    setZone('')
    setRack('')
    setBinCode('')
    setDescription('')
    void loadData()
  }, [isOpen, warehouse, loadData])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!warehouse) return
    if (!binCode.trim()) {
      setError('Bin code is required.')
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      await warehouseBinService.createBin({
        warehouseId: warehouse.id,
        zone: zone.trim() || null,
        rack: rack.trim() || null,
        binCode: binCode.trim(),
        description: description.trim() || null,
      })
      toast.success(`Bin "${binCode.trim().toUpperCase()}" added`)
      setBinCode('')
      setDescription('')
      await loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create bin')
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggle = async (bin: WarehouseBin) => {
    try {
      await warehouseBinService.toggleBinStatus(bin.id)
      await loadData()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle bin status')
    }
  }

  return (
    <Modal
      isOpen={isOpen && Boolean(warehouse)}
      onClose={onClose}
      className="!max-w-[760px] max-h-[90vh] overflow-y-auto"
    >
      <ModalHeader
        title={warehouse ? `Zone / Rack / Bins · ${warehouse.name}` : 'Warehouse Bins'}
        subtitle={warehouse ? `${warehouse.warehouseCode} — organize put-away and picking locations.` : undefined}
        onClose={onClose}
      />

      <div className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="flex items-center gap-4 border-b border-hairline pb-2 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('bins')}
            className={`cursor-pointer pb-1 border-b-2 transition-colors ${
              tab === 'bins' ? 'border-primary text-ink' : 'border-transparent text-ink-subtle hover:text-ink'
            }`}
          >
            Bins ({bins.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('balances')}
            className={`cursor-pointer pb-1 border-b-2 transition-colors ${
              tab === 'balances' ? 'border-primary text-ink' : 'border-transparent text-ink-subtle hover:text-ink'
            }`}
          >
            Bin stock balances ({balances.length})
          </button>
        </div>

        {tab === 'bins' ? (
          <div className="space-y-4">
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <Input
                dense
                label="Zone"
                placeholder="Z-A"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                disabled={isSaving}
              />
              <Input
                dense
                label="Rack"
                placeholder="R-01"
                value={rack}
                onChange={(e) => setRack(e.target.value)}
                disabled={isSaving}
              />
              <Input
                dense
                label="Bin code *"
                placeholder="A1-01"
                value={binCode}
                onChange={(e) => setBinCode(e.target.value)}
                disabled={isSaving}
              />
              <Input
                dense
                label="Notes"
                placeholder="Optional"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={isSaving}
              />
              <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
                <Plus className="h-3.5 w-3.5" />
                Add bin
              </Button>
            </form>

            {isLoading ? (
              <p className="text-xs text-ink-subtle py-4 text-center">Loading bins...</p>
            ) : bins.length === 0 ? (
              <TableEmptyState
                title="No bins defined"
                description="Add a Zone / Rack / Bin code above to enable bin-level tracking in this warehouse."
              />
            ) : (
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Location</TH>
                    <TH>Zone</TH>
                    <TH>Rack</TH>
                    <TH>Bin code</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Action</TH>
                  </tr>
                </THead>
                <TBody>
                  {bins.map((b) => (
                    <TR key={b.id}>
                      <TD className="font-medium text-ink">{b.fullLocationCode}</TD>
                      <TD className="text-ink-subtle">{b.zone || '—'}</TD>
                      <TD className="text-ink-subtle">{b.rack || '—'}</TD>
                      <TD className="tabular-nums text-ink">{b.binCode}</TD>
                      <TD>
                        <Badge variant={b.active ? 'success' : 'neutral'} size="sm">
                          {b.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TD>
                      <TD className="text-right">
                        <Button type="button" variant="ghost" size="sm" onClick={() => void handleToggle(b)}>
                          <Power className="h-3.5 w-3.5" />
                          {b.active ? 'Disable' : 'Enable'}
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </div>
        ) : balances.length === 0 ? (
          <TableEmptyState
            title="No bin-level stock balances"
            description="Assign a bin on Goods Receipts, Material Issues, Bin Transfers, or Cycle Counts to view live stock per bin."
          />
        ) : (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Bin</TH>
                <TH>Item</TH>
                <TH className="text-right">Qty on hand</TH>
                <TH>UOM</TH>
              </tr>
            </THead>
            <TBody>
              {balances.map((row) => (
                <TR key={`${row.binId}-${row.itemId}`}>
                  <TD className="font-medium text-ink">
                    {[row.zone, row.rack, row.binCode].filter(Boolean).join(' / ')}
                  </TD>
                  <TD>
                    <p className="font-medium text-ink">{row.itemName}</p>
                    <p className="text-xs text-ink-subtle">{row.itemCode}</p>
                  </TD>
                  <TD className="text-right tabular-nums font-medium text-ink">
                    {formatQuantity(row.quantityOnHand)}
                  </TD>
                  <TD className="text-xs text-ink-subtle uppercase">{row.unitOfMeasure}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </div>
    </Modal>
  )
}

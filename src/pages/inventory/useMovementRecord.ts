import { useRef, useState } from 'react'
import { inventoryService } from '../../services/inventoryService'
import { procurementService } from '../../services/procurementService'
import { dispatchService } from '../../services/dispatchService'
import type { OpeningStock, StockAdjustment, StockTransfer } from '../../types/inventory'
import type { GoodsReceipt } from '../../types/procurement'
import type { DispatchOrder } from '../../types/dispatch'

export type MovementRecord =
  | { kind: 'receipt'; data: GoodsReceipt }
  | { kind: 'opening'; data: OpeningStock }
  | { kind: 'transfer'; data: StockTransfer }
  | { kind: 'adjustment'; data: StockAdjustment }
  | { kind: 'dispatch'; data: DispatchOrder }

interface MovementReference {
  goodsReceiptId?: number | null
  openingStockId?: number | null
  stockTransferId?: number | null
  stockAdjustmentId?: number | null
  dispatchOrderId?: number | null
  openingBalanceRow?: boolean
}

export function hasMovementRecord(row: MovementReference) {
  return !row.openingBalanceRow && Boolean(
    row.goodsReceiptId || row.openingStockId || row.stockTransferId || row.stockAdjustmentId || row.dispatchOrderId
  )
}

async function loadMovementRecord(row: MovementReference): Promise<MovementRecord | null> {
  if (row.goodsReceiptId) return { kind: 'receipt', data: await procurementService.getGoodsReceiptById(row.goodsReceiptId) }
  if (row.openingStockId) return { kind: 'opening', data: await inventoryService.getOpeningStockById(row.openingStockId) }
  if (row.stockTransferId) return { kind: 'transfer', data: await inventoryService.getStockTransferById(row.stockTransferId) }
  if (row.stockAdjustmentId) return { kind: 'adjustment', data: await inventoryService.getStockAdjustmentById(row.stockAdjustmentId) }
  if (row.dispatchOrderId) return { kind: 'dispatch', data: await dispatchService.getDispatchOrderById(row.dispatchOrderId) }
  return null
}

export function useMovementRecord<Key extends number | string>(onError: (message: string) => void) {
  const [selection, setSelection] = useState<{ key: Key; record: MovementRecord } | null>(null)
  const [loadingKey, setLoadingKey] = useState<Key | null>(null)
  const latestRequest = useRef(0)

  const close = () => {
    latestRequest.current += 1
    setSelection(null)
    setLoadingKey(null)
  }

  const open = async (row: MovementReference, key: Key) => {
    const request = ++latestRequest.current
    setLoadingKey(key)
    try {
      const record = await loadMovementRecord(row)
      if (request === latestRequest.current && record) setSelection({ key, record })
    } catch (err: unknown) {
      if (request === latestRequest.current) {
        onError(err instanceof Error ? err.message : 'Failed to open transaction details.')
      }
    } finally {
      if (request === latestRequest.current) setLoadingKey(null)
    }
  }

  return { selection, loadingKey, open, close }
}

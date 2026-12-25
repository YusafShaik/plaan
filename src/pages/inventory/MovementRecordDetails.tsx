import { GoodsReceiptDetailsModal } from '../procurement/GoodsReceiptDetailsModal'
import { DispatchDetailsModal } from '../dispatch/DispatchDetailsModal'
import { OpeningStockDetailsModal } from './OpeningStockDetailsModal'
import { StockTransferDetailsModal } from './StockTransferDetailsModal'
import { StockAdjustmentDetailsModal } from './StockAdjustmentDetailsModal'
import type { MovementRecord } from './useMovementRecord'

export function MovementRecordDetails({ record, onClose }: {
  record: MovementRecord | undefined
  onClose: () => void
}) {
  switch (record?.kind) {
    case 'receipt':
      return <GoodsReceiptDetailsModal isOpen receipt={record.data} onClose={onClose} />
    case 'opening':
      return <OpeningStockDetailsModal isOpen openingStock={record.data} onClose={onClose} />
    case 'transfer':
      return <StockTransferDetailsModal isOpen transfer={record.data} onClose={onClose} />
    case 'adjustment':
      return <StockAdjustmentDetailsModal isOpen adjustment={record.data} onClose={onClose} />
    case 'dispatch':
      return <DispatchDetailsModal isOpen dispatch={record.data} onClose={onClose} />
    default:
      return null
  }
}

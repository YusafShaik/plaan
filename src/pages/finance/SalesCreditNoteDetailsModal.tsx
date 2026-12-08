import { financeService } from '../../services/financeService'
import { SettlementDetailsDrawer } from './SettlementDetailsDrawer'
import type { SalesCreditNote } from '../../types/finance'

export interface SalesCreditNoteDetailsModalProps {
  isOpen: boolean
  creditNote: SalesCreditNote | null
  onClose: () => void
  onEdit?: (creditNote: SalesCreditNote) => void
  onDeleted?: () => void
  onPosted?: (creditNote: SalesCreditNote) => void
}

export function SalesCreditNoteDetailsModal({
  isOpen,
  creditNote,
  onClose,
  onEdit,
  onDeleted,
  onPosted,
}: SalesCreditNoteDetailsModalProps) {
  const stockNote =
    creditNote?.receiveStock && creditNote.warehouseName
      ? `Stock received to ${creditNote.warehouseName}`
      : creditNote?.receiveStock
        ? 'Stock received'
        : undefined

  return (
    <SettlementDetailsDrawer
      isOpen={isOpen}
      record={
        creditNote
          ? {
              id: creditNote.id,
              number: creditNote.creditNoteNumber,
              date: creditNote.creditNoteDate,
              invoiceNumber: creditNote.invoiceNumber,
              partyName: creditNote.customerName,
              invoiceTotal: creditNote.invoiceTotal,
              amount: creditNote.amount,
              outstandingAmount: creditNote.outstandingAmount,
              notes: [creditNote.notes || creditNote.reason, stockNote].filter(Boolean).join('\n') || undefined,
              status: creditNote.status,
            }
          : null
      }
      dateLabel="Credit note date"
      invoiceLabel="Sales invoice"
      amountLabel="Credit amount"
      outstandingLabel="Outstanding receivable"
      postButtonLabel="Post credit note"
      kind="credit-note"
      deleteConfirmTitle="Delete draft credit note?"
      deleteConfirmDescription="This draft sales credit note will be permanently deleted."
      onClose={onClose}
      onEdit={() => {
        if (creditNote) onEdit?.(creditNote)
      }}
      onPost={async (id) => {
        const updated = await financeService.postSalesCreditNote(id)
        onPosted?.(updated)
      }}
      onDelete={async (id) => {
        await financeService.deleteSalesCreditNote(id)
        onDeleted?.()
      }}
    />
  )
}

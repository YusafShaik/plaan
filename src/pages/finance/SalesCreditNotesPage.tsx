import { CreateSalesCreditNoteModal } from './CreateSalesCreditNoteModal'
import { SalesCreditNoteDetailsModal } from './SalesCreditNoteDetailsModal'
import { SettlementListPage } from './SettlementListPage'
import { financeService } from '../../services/financeService'
import type { SalesCreditNote } from '../../types/finance'

export function SalesCreditNotesPage(props: {
  initialInvoiceId?: number | null
  onConsumedInitialInvoice?: () => void
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
} = {}) {
  return (
    <SettlementListPage<SalesCreditNote>
      {...props}
      showPaymentColumn={false}
      searchPlaceholder="Search credit notes..."
      numberHeader="Credit note"
      partyHeader="Customer"
      itemLabel="credit notes"
      emptyTitle="No credit notes found"
      emptyDescription="Issue a credit note against a posted sales invoice."
      deleteTitle="Delete draft credit note?"
      deleteDescription="This draft sales credit note will be permanently deleted."
      postVerb="Post credit note"
      fetchList={financeService.getSalesCreditNotes}
      postItem={financeService.postSalesCreditNote}
      deleteItem={financeService.deleteSalesCreditNote}
      toRow={(r) => ({
        id: r.id,
        number: r.creditNoteNumber,
        date: r.creditNoteDate,
        invoiceNumber: r.invoiceNumber,
        partyName: r.customerName,
        amount: r.amount,
        status: r.status,
      })}
      renderModals={({
        isCreateOpen,
        closeCreate,
        itemToEdit,
        preselectedInvoiceId,
        selectedItem,
        isDetailsOpen,
        closeDetails,
        openEditFromDetails,
        reload,
      }) => (
        <>
          <CreateSalesCreditNoteModal
            isOpen={isCreateOpen}
            onClose={closeCreate}
            onSuccess={reload}
            creditNoteToEdit={itemToEdit}
            preselectedInvoiceId={preselectedInvoiceId}
          />
          <SalesCreditNoteDetailsModal
            isOpen={isDetailsOpen}
            creditNote={selectedItem}
            onClose={closeDetails}
            onEdit={openEditFromDetails}
            onDeleted={reload}
            onPosted={reload}
          />
        </>
      )}
    />
  )
}

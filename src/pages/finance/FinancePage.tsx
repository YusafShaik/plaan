import { useEffect, useState } from 'react'
import { Plus, Settings2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { getSidebarSubItem } from '../../components/layout/navConfig'
import { consumeNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { PurchaseInvoicesPage } from './PurchaseInvoicesPage'
import { SalesInvoicesPage } from './SalesInvoicesPage'
import { SupplierPaymentsPage } from './SupplierPaymentsPage'
import { CustomerReceiptsPage } from './CustomerReceiptsPage'
import { ExpensesPage } from './ExpensesPage'
import { CustomerCreditPage } from './CustomerCreditPage'
import { SalesCreditNotesPage } from './SalesCreditNotesPage'
import { AccountingPage } from './AccountingPage'
import { GstReturnsPage } from './GstReturnsPage'

export type FinanceTab =
  | 'purchase-invoices'
  | 'sales-invoices'
  | 'payments'
  | 'receipts'
  | 'credit-notes'
  | 'expenses'
  | 'customer-credit'
  | 'accounting'
  | 'gst-returns'

const FINANCE_SECTIONS = new Set<FinanceTab>([
  'purchase-invoices',
  'sales-invoices',
  'payments',
  'receipts',
  'credit-notes',
  'expenses',
  'customer-credit',
  'accounting',
  'gst-returns',
])

const TAB_KEY = 'plaan_tab_finance'

export interface FinancePageProps {
  initialSection?: string | null
  onInitialSectionConsumed?: () => void
  onActiveSectionChange?: (section: string) => void
}

export function FinancePage({
  initialSection = null,
  onInitialSectionConsumed,
  onActiveSectionChange,
}: FinancePageProps = {}) {
  const [intent] = useState(() => consumeNavIntent('finance'))
  const [activeTab, setActiveTab] = useState<FinanceTab>(() => {
    if (intent?.section && FINANCE_SECTIONS.has(intent.section as FinanceTab)) {
      return intent.section as FinanceTab
    }
    if (initialSection && FINANCE_SECTIONS.has(initialSection as FinanceTab)) {
      return initialSection as FinanceTab
    }
    const saved = sessionStorage.getItem(TAB_KEY)
    return saved && FINANCE_SECTIONS.has(saved as FinanceTab)
      ? (saved as FinanceTab)
      : 'purchase-invoices'
  })
  const [isPurchaseInvOpen, setIsPurchaseInvOpen] = useState(
    () =>
      intent?.action === 'create' &&
      (!intent?.section || intent.section === 'purchase-invoices')
  )
  const [isSalesInvOpen, setIsSalesInvOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'sales-invoices'
  )
  const [isPaymentOpen, setIsPaymentOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'payments'
  )
  const [isReceiptOpen, setIsReceiptOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'receipts'
  )
  const [isCreditNoteOpen, setIsCreditNoteOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'credit-notes'
  )
  const [isExpenseOpen, setIsExpenseOpen] = useState(
    () => intent?.action === 'create' && intent?.section === 'expenses'
  )
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false)
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false)

  useEffect(() => {
    sessionStorage.setItem(TAB_KEY, activeTab)
    onActiveSectionChange?.(activeTab)
  }, [activeTab, onActiveSectionChange])

  useEffect(() => {
    if (!initialSection || !FINANCE_SECTIONS.has(initialSection as FinanceTab)) return
    Promise.resolve().then(() => {
      setActiveTab(initialSection as FinanceTab)
      onInitialSectionConsumed?.()
    })
  }, [initialSection, onInitialSectionConsumed])

  useCreateHotkey(() => {
    if (activeTab === 'purchase-invoices') setIsPurchaseInvOpen(true)
    else if (activeTab === 'sales-invoices') setIsSalesInvOpen(true)
    else if (activeTab === 'payments') setIsPaymentOpen(true)
    else if (activeTab === 'receipts') setIsReceiptOpen(true)
    else if (activeTab === 'credit-notes') setIsCreditNoteOpen(true)
    else if (activeTab === 'expenses') setIsExpenseOpen(true)
  })

  const meta = getSidebarSubItem('finance', activeTab)
  const isWide = activeTab === 'accounting'

  return (
    <ContentCanvas
      wide={isWide}
      maxWidth={activeTab === 'gst-returns' ? 880 : 'var(--content-max)'}
      className="space-y-6"
    >
      <PageHeader
        title={meta?.label ?? 'Finance'}
        description={meta?.description ?? 'Invoices, payments, and expenses.'}
        actions={
          <>
            {activeTab === 'expenses' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsManageCategoriesOpen(true)}
              >
                <Settings2 className="h-3.5 w-3.5" />
                Manage categories
              </Button>
            )}
            {activeTab === 'purchase-invoices' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsPurchaseInvOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                New invoice
              </Button>
            )}
            {activeTab === 'sales-invoices' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsSalesInvOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                New invoice
              </Button>
            )}
            {activeTab === 'payments' && (
              <Button variant="primary" size="sm" onClick={() => setIsPaymentOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Record payment
              </Button>
            )}
            {activeTab === 'receipts' && (
              <Button variant="primary" size="sm" onClick={() => setIsReceiptOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Record receipt
              </Button>
            )}
            {activeTab === 'credit-notes' && (
              <Button variant="primary" size="sm" onClick={() => setIsCreditNoteOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Issue credit note
              </Button>
            )}
            {activeTab === 'expenses' && (
              <Button variant="primary" size="sm" onClick={() => setIsExpenseOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New expense
              </Button>
            )}
            {activeTab === 'accounting' && (
              <Button variant="primary" size="sm" onClick={() => setIsJournalModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Manual journal
              </Button>
            )}
          </>
        }
      />

      <div>
        {activeTab === 'purchase-invoices' && (
          <PurchaseInvoicesPage
            isModalOpen={isPurchaseInvOpen}
            setIsModalOpen={setIsPurchaseInvOpen}
          />
        )}
        {activeTab === 'sales-invoices' && (
          <SalesInvoicesPage
            isModalOpen={isSalesInvOpen}
            setIsModalOpen={setIsSalesInvOpen}
          />
        )}
        {activeTab === 'payments' && (
          <SupplierPaymentsPage
            isModalOpen={isPaymentOpen}
            setIsModalOpen={setIsPaymentOpen}
          />
        )}
        {activeTab === 'receipts' && (
          <CustomerReceiptsPage
            isModalOpen={isReceiptOpen}
            setIsModalOpen={setIsReceiptOpen}
          />
        )}
        {activeTab === 'credit-notes' && (
          <SalesCreditNotesPage
            isModalOpen={isCreditNoteOpen}
            setIsModalOpen={setIsCreditNoteOpen}
          />
        )}
        {activeTab === 'expenses' && (
          <ExpensesPage
            isModalOpen={isExpenseOpen}
            setIsModalOpen={setIsExpenseOpen}
            isManageOpen={isManageCategoriesOpen}
            setIsManageOpen={setIsManageCategoriesOpen}
          />
        )}
        {activeTab === 'customer-credit' && <CustomerCreditPage />}
        {activeTab === 'accounting' && (
          <AccountingPage
            isJournalModalOpen={isJournalModalOpen}
            setIsJournalModalOpen={setIsJournalModalOpen}
          />
        )}
        {activeTab === 'gst-returns' && <GstReturnsPage />}
      </div>
    </ContentCanvas>
  )
}

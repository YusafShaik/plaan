import { useEffect, useState, type ComponentType } from 'react'
import { CustomerOutstandingReport } from './CustomerOutstandingReport'
import { SupplierOutstandingReport } from './SupplierOutstandingReport'
import { PendingDispatchesReport } from './PendingDispatchesReport'
import { PendingPurchaseOrdersReport } from './PendingPurchaseOrdersReport'
import { PurchaseSummaryReport } from './PurchaseSummaryReport'
import { StockSummaryReport } from './StockSummaryReport'
import { StockMovementsReport } from './StockMovementsReport'
import { MaterialConsumptionReport } from './MaterialConsumptionReport'
import { ProductionSummaryReport } from './ProductionSummaryReport'
import { InspectionSummaryReport } from './InspectionSummaryReport'
import { EquipmentDowntimeReport } from './EquipmentDowntimeReport'
import { MaintenanceHistoryReport } from './MaintenanceHistoryReport'
import { DueOverdueMaintenanceReport } from './DueOverdueMaintenanceReport'
import { ExpenseReport } from './ExpenseReport'
import { navigatePlaan } from '../../lib/navigate'
import { resolveReportId, saveLastReportId, type ReportCategoryId } from './reportCatalog'
import { ReportsLibrary } from './ReportsLibrary'

const REPORT_VIEWERS: Record<string, ComponentType<{ onBack: () => void }>> = {
  'customer-outstanding': CustomerOutstandingReport,
  'supplier-outstanding': SupplierOutstandingReport,
  'pending-dispatches': PendingDispatchesReport,
  'pending-purchase-orders': PendingPurchaseOrdersReport,
  'purchase-summary': PurchaseSummaryReport,
  'stock-summary': StockSummaryReport,
  'stock-movements': StockMovementsReport,
  'material-consumption': MaterialConsumptionReport,
  'production-summary': ProductionSummaryReport,
  'inspection-summary': InspectionSummaryReport,
  'equipment-downtime': EquipmentDowntimeReport,
  'maintenance-history': MaintenanceHistoryReport,
  'due-overdue-maintenance': DueOverdueMaintenanceReport,
  'expense-report': ExpenseReport,
}

export interface ReportsPageProps {
  initialReportId?: string | null
}

export function ReportsPage({ initialReportId = null }: ReportsPageProps = {}) {
  const activeId = resolveReportId(initialReportId)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<'all' | ReportCategoryId>('all')

  useEffect(() => {
    if (activeId) saveLastReportId(activeId)
  }, [activeId])

  const ActiveReport = activeId ? REPORT_VIEWERS[activeId] : undefined
  if (!ActiveReport) {
    return <ReportsLibrary search={search} onSearchChange={setSearch} category={category} onCategoryChange={setCategory} />
  }

  return (
    <ActiveReport
      key={activeId}
      onBack={() => navigatePlaan({ tab: 'reports' })}
    />
  )
}

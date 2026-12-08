import { useEffect, type ComponentType } from 'react'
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
import { DEFAULT_REPORT_ID, resolveReportId, saveLastReportId } from './reportCatalog'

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
  onInitialReportConsumed?: () => void
}

export function ReportsPage({ initialReportId = null }: ReportsPageProps = {}) {
  const activeId = resolveReportId(initialReportId)

  useEffect(() => {
    saveLastReportId(activeId)
  }, [activeId])

  const ActiveReport = REPORT_VIEWERS[activeId] ?? CustomerOutstandingReport

  return (
    <ActiveReport
      onBack={() => navigatePlaan({ tab: 'reports', reportId: DEFAULT_REPORT_ID })}
    />
  )
}

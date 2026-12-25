import { useCallback, useEffect, useMemo, useState } from 'react'
import { ReportPageLayout, ReportSummaryCards } from './ReportPageLayout'
import { useReportQuery } from './useReportQuery'
import { DateField } from '../../components/ui/DateField'
import { Select } from '../../components/ui/Select'
import { Table, THead, TBody, TR, TH, TD, RefLink, TablePagination } from '../../components/ui/Table'
import { MaintenanceWorkOrderDetailsModal } from '../maintenance/MaintenanceWorkOrderDetailsModal'
import { maintenanceService } from '../../services/maintenanceService'
import { reportsService } from '../../services/reportsService'
import type { Equipment, MaintenanceWorkOrder } from '../../types/maintenance'
import type {
  EquipmentDowntimeRow,
  EquipmentDowntimeRestorationStatus,
} from '../../types/reports'

export interface EquipmentDowntimeReportProps {
  onBack: () => void
}

type RestorationFilter = '' | EquipmentDowntimeRestorationStatus

function firstDayOfMonthIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatDuration(minutes?: number | null) {
  if (minutes == null) return '—'
  const hours = minutes / 60
  const formatted = hours.toLocaleString('en-IN', {
    minimumFractionDigits: hours % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  })
  return `${formatted} hrs`
}

export function EquipmentDowntimeReport({ onBack }: EquipmentDowntimeReportProps) {
  const [fromDate, setFromDate] = useState(firstDayOfMonthIso)
  const [toDate, setToDate] = useState(todayIso)
  const [equipmentId, setEquipmentId] = useState<number | ''>('')
  const [restorationStatus, setRestorationStatus] = useState<RestorationFilter>('')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [isExporting, setIsExporting] = useState(false)

  const [selectedWorkOrder, setSelectedWorkOrder] = useState<MaintenanceWorkOrder | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  useEffect(() => {
    maintenanceService
      .getEquipment({ size: 200 })
      .then((pageData) => setEquipment(pageData.content))
      .catch(() => setEquipment([]))
  }, [])

  const filterParams = useMemo(() => ({
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    equipmentId: equipmentId === '' ? undefined : equipmentId,
    restorationStatus: restorationStatus || undefined,
  }), [fromDate, toDate, equipmentId, restorationStatus])

  const query = useCallback(
    () => reportsService.getEquipmentDowntime({
      ...filterParams,
      page,
      size: pageSize,
    }),
    [filterParams, page, pageSize],
  )
  const { report, isLoading, error, setError } = useReportQuery(query, 'Failed to load equipment downtime.')

  const maxDowntime = useMemo(() => {
    if (!report?.byEquipment.length) return 0
    return Math.max(...report.byEquipment.map((e) => e.downtimeMinutes))
  }, [report])

  const openWorkOrder = async (row: EquipmentDowntimeRow) => {
    try {
      const workOrder = await maintenanceService.getWorkOrderById(row.rootWorkOrderId)
      setSelectedWorkOrder(workOrder)
      setIsDetailsOpen(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open work order')
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    setError(null)
    try {
      await reportsService.exportEquipmentDowntimeCsv(filterParams)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <>
      <ReportPageLayout
        recordDetails={{
          open: isDetailsOpen && !!selectedWorkOrder,
          content: (
              <MaintenanceWorkOrderDetailsModal
                isOpen={isDetailsOpen}
                workOrder={selectedWorkOrder}
                onClose={() => {
                  setIsDetailsOpen(false)
                  setSelectedWorkOrder(null)
                }}
              />
          ),
        }}
        categoryLabel="Maintenance"
        title="Equipment Downtime"
        description="Breakdown downtime across equipment, including ongoing and restored events."
        onBack={onBack}
        onExport={() => void handleExport()}
        exportDisabled={
          isExporting || isLoading || !report || report.summary.totalBreakdownEvents === 0
        }
        period={{
          from: fromDate,
          to: toDate,
          onChange: (from, to) => {
            setFromDate(from)
            setToDate(to)
            setPage(0)
          },
        }}
        filterCount={[equipmentId, restorationStatus].filter(Boolean).length}
        onClearFilters={() => {
          setEquipmentId('')
          setRestorationStatus('')
          setPage(0)
        }}
        error={error}
        isLoading={isLoading}
        resultCount={report?.events.totalElements}
        breakdown={
          report && report.byEquipment.length > 0 && (
            <section className="space-y-3 mb-5">
              <h2 className="text-sm font-semibold text-ink">Downtime by equipment</h2>
              <div className="space-y-4 py-1">
                {report.byEquipment.map((item) => {
                  const pct =
                    maxDowntime > 0
                      ? Math.max(4, Math.round((item.downtimeMinutes / maxDowntime) * 100))
                      : 0
                  return (
                    <div key={item.equipmentId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-medium text-ink">
                          {item.equipmentName}
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatDuration(item.downtimeMinutes)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        }
        filters={
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <DateField
              label="From Date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value)
                setPage(0)
              }}
            />
            <DateField
              label="To Date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value)
                setPage(0)
              }}
            />
            <Select
              label="Equipment"
              value={equipmentId === '' ? '' : equipmentId}
              onChange={(v) => {
                setEquipmentId(v ? Number(v) : '')
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Equipment' },
                ...equipment.map((eq) => ({
                  value: eq.id,
                  label: `${eq.equipmentCode} — ${eq.equipmentName}`,
                })),
              ]}
            />
            <Select
              label="Restoration Status"
              value={restorationStatus}
              onChange={(v) => {
                setRestorationStatus(v as RestorationFilter)
                setPage(0)
              }}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'RESTORED', label: 'Restored' },
                { value: 'ONGOING', label: 'Ongoing' },
              ]}
            />
          </div>
        }
        summary={
          report ? (
            <ReportSummaryCards
              items={[
                {
                  label: 'Total Breakdown Events',
                  value: report.summary.totalBreakdownEvents,
                },
                {
                  label: 'Total Downtime',
                  value: formatDuration(report.summary.totalDowntimeMinutes),
                },
                {
                  label: 'Restored Events',
                  value: report.summary.restoredEvents,
                },
                {
                  label: 'Ongoing Breakdowns',
                  value: report.summary.ongoingBreakdowns,
                },
              ]}
            />
          ) : null
        }
      >
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">Breakdown history</h2>
          <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Equipment / WO</TH>
                  <TH>Breakdown</TH>
                  <TH data-detail-secondary>Maintenance Start</TH>
                  <TH data-detail-secondary>Restored</TH>
                  <TH>Downtime</TH>
                  <TH data-detail-secondary>In Period</TH>
                  <TH>Status</TH>
                </tr>
              </THead>
              <TBody>
                {isLoading && !report ? (
                  <TR>
                    <TD colSpan={7} className="py-14 text-center text-ink-subtle">
                      Loading equipment downtime...
                    </TD>
                  </TR>
                ) : !report || report.events.content.length === 0 ? (
                  <TR>
                    <TD colSpan={7} className="py-14 text-center text-ink-subtle">
                      No breakdown events match the selected filters.
                    </TD>
                  </TR>
                ) : (
                  report.events.content.map((row) => (
                    <TR
                      key={row.rootWorkOrderId}
                      clickable
                      selected={selectedWorkOrder?.id === row.rootWorkOrderId}
                      onClick={() => void openWorkOrder(row)}
                    >
                      <TD>
                        <div className="text-sm text-ink">{row.equipmentName}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                          <RefLink>{row.workOrderNumber}</RefLink>
                          <span className="text-xs text-ref text-ink-subtle">
                            {row.equipmentCode}
                          </span>
                        </div>
                        {row.breakdownDescription && (
                          <div className="text-xs text-ink-subtle mt-0.5 line-clamp-1">
                            {row.breakdownDescription}
                          </div>
                        )}
                      </TD>
                      <TD className="text-xs text-ink-subtle">
                        {formatDateTime(row.breakdownAt)}
                      </TD>
                      <TD data-detail-secondary className="text-xs text-ink-subtle">
                        {formatDateTime(row.maintenanceStartAt)}
                      </TD>
                      <TD data-detail-secondary className="text-xs text-ink-subtle">
                        {formatDateTime(row.restorationAt)}
                      </TD>
                      <TD className="tabular-nums text-xs tabular-nums">
                        {formatDuration(row.downtimeMinutes)}
                      </TD>
                      <TD data-detail-secondary className="tabular-nums text-xs tabular-nums">
                        {formatDuration(row.downtimeInPeriodMinutes)}
                      </TD>
                      <TD
                        className={`text-sm font-medium ${
                          row.restorationStatus === 'RESTORED'
                            ? 'text-success'
                            : 'text-destructive'
                        }`}
                      >
                        {row.restorationStatus === 'RESTORED' ? 'Restored' : 'Ongoing'}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
            {report && (
              <TablePagination
                page={page}
                totalPages={report.events.totalPages}
                totalElements={report.events.totalElements}
                count={report.events.content.length}
                itemLabel="events"
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setPage(0)
                }}
                onPageChange={setPage}
              />
            )}
        </section>
      </ReportPageLayout>

    </>
  )
}

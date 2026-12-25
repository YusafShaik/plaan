import { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
  RowActions,
  RowActionButton,
} from '../../components/ui/Table'
import { Alert } from '../../components/ui/Alert'
import { CreateInspectionTemplateModal } from './CreateInspectionTemplateModal'
import { InspectionTemplateDetailsModal } from './InspectionTemplateDetailsModal'
import { qualityService } from '../../services/qualityService'
import { confirmAction, toast } from '../../lib/feedback'
import type {
  InspectionTemplate,
  InspectionTemplateStatus,
  InspectionType,
} from '../../types/quality'
import type { PageResponse } from '../../types/masterData'

const TYPE_LABEL: Record<InspectionType, string> = {
  INCOMING: 'Incoming',
  FINISHED_GOODS: 'Finished goods',
}

const STATUS_FILTERS: { value: InspectionTemplateStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'INACTIVE', label: 'Inactive' },
]

export interface InspectionTemplatesPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function InspectionTemplatesPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: InspectionTemplatesPageProps = {}) {
  const [templates, setTemplates] = useState<InspectionTemplate[]>([])
  const [pageData, setPageData] = useState<PageResponse<InspectionTemplate> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<InspectionTemplateStatus | ''>('')
  const [typeFilter, setTypeFilter] = useState<InspectionType | ''>('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateOpen = setControlledModalOpen || setInternalModalOpen
  const [templateToEdit, setTemplateToEdit] = useState<InspectionTemplate | null>(null)
  const [selected, setSelected] = useState<InspectionTemplate | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [processingId, setProcessingId] = useState<number | null>(null)

  const load = useCallback(
    (page = 0) => {
      setError(null)
      qualityService
        .getTemplates({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          inspectionType: typeFilter || undefined,
          page,
          size: pageSize,
        })
        .then((res) => {
          setTemplates(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load templates.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, typeFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => load(0), 200)
    return () => clearTimeout(timer)
  }, [load])

  const handleActivate = async (template: InspectionTemplate) => {
    setProcessingId(template.id)
    try {
      await qualityService.activateTemplate(template.id)
      toast.success(`Template ${template.templateCode} activated`)
      load(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to activate template.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDeactivate = async (template: InspectionTemplate) => {
    const ok = await confirmAction({
      title: 'Deactivate template?',
      description: `${template.templateCode} will no longer be used for new inspections.`,
      confirmLabel: 'Deactivate',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(template.id)
    try {
      await qualityService.deactivateTemplate(template.id)
      toast.success(`Template ${template.templateCode} deactivated`)
      load(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to deactivate template.')
    } finally {
      setProcessingId(null)
    }
  }

  const openDetails = (template: InspectionTemplate) => {
    setSelected(template)
    setIsDetailsOpen(true)
  }

  const hasFilters = Boolean(search || statusFilter || typeFilter)

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setTypeFilter('')
  }

  return (
    <>
      <ListPageShell
        stickyContent
        toolbar={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search templates..."
              className="w-64 sm:w-72"
            />
            <FilterToolbar
              label="Type"
              options={[
                { id: '', label: 'All types' },
                { id: 'INCOMING', label: 'Incoming' },
                { id: 'FINISHED_GOODS', label: 'Finished goods' },
              ]}
              value={typeFilter}
              onChange={(id) => setTypeFilter(id as InspectionType | '')}
            />
            <FilterToolbar
              label="Status"
              options={STATUS_FILTERS.map((f) => ({ id: f.value, label: f.label }))}
              value={statusFilter}
              onChange={(id) => setStatusFilter(id as InspectionTemplateStatus | '')}
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </>
        }
        metrics={
          <SummaryStrip
            items={[
              {
                label: 'Total templates',
                value: pageData?.totalElements ?? templates.length,
                hint: `${templates.length} shown on page`,
                info: 'Total inspection templates matching your active filters.',
              },
              {
                label: 'Active (page)',
                value: templates.filter((t) => t.status === 'ACTIVE').length,
                hint: 'In production QC',
                info: 'Active templates on this page used during QC checks.',
                tone: 'success',
              },
              {
                label: 'Drafts (page)',
                value: templates.filter((t) => t.status === 'DRAFT').length,
                hint: 'Awaiting activation',
                info: 'Draft templates on this page not yet activated.',
                tone: templates.some((t) => t.status === 'DRAFT') ? 'warning' : 'default',
              },
              {
                label: 'Parameters (page)',
                value: templates.reduce(
                  (s, t) => s + Number(t.parametersCount ?? t.parameters?.length ?? 0),
                  0
                ),
                hint: 'Check rows on page',
                info: 'Total defined QC parameters across templates visible on this page.',
                tone: 'info',
              },
            ]}
          />
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="destructive">{error}</Alert>
          </div>
        )}

        <TableDetailLayout
          open={isDetailsOpen && !!selected}
          detail={
            <InspectionTemplateDetailsModal
              isOpen={isDetailsOpen}
              template={selected}
              onClose={() => {
                setIsDetailsOpen(false)
                setSelected(null)
              }}
              onEdit={(t) => {
                setTemplateToEdit(t)
                setIsCreateOpen(true)
              }}
              onChanged={() => load(currentPage)}
            />
          }
        >
          <Table variant="list" bare className="overflow-visible">
          <THead>
            <tr>
              <TH className="w-[14%]">Code</TH>
              <TH className="w-[39%]">Item &amp; template</TH>
              <TH data-detail-secondary className="w-[16%]">Type</TH>
              <TH data-detail-secondary className="w-[13%] text-right">Parameters</TH>
              <TH className="w-[18%] text-right">Status</TH>
              <TH className="w-[1%] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && templates.length === 0 ? (
              <TR>
                <TD colSpan={6} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading templates...
                </TD>
              </TR>
            ) : templates.length === 0 ? (
              <TR className="hover:bg-transparent">
                <TD colSpan={6} className="p-0">
                  <TableEmptyState
                    icon={<ClipboardList className="h-5 w-5" />}
                    title="No templates found"
                    description={
                      hasFilters
                        ? 'No inspection templates match your current search or filters.'
                        : 'Define quality checks for an item using "+ New template" above.'
                    }
                    action={
                      hasFilters ? (
                        <Button variant="secondary" size="sm" onClick={clearFilters}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset filters
                        </Button>
                      ) : undefined
                    }
                  />
                </TD>
              </TR>
            ) : (
              templates.map((template) => {
                const isBusy = processingId === template.id
                const paramCount = template.parametersCount ?? template.parameters?.length ?? 0

                return (
                  <TR
                    key={template.id}
                    clickable
                    selected={isDetailsOpen && selected?.id === template.id}
                    aria-expanded={isDetailsOpen && selected?.id === template.id}
                    onClick={() => openDetails(template)}
                  >
                    <TD className="whitespace-nowrap">
                      <span className="text-ref-link">{template.templateCode}</span>
                    </TD>
                      <TD>
                        <div className="min-w-0">
                          <p className="font-medium text-ink truncate">{template.itemName}</p>
                          {template.templateName && (
                            <p className="text-xs text-ink-tertiary truncate mt-0.5">
                              {template.templateName}
                            </p>
                          )}
                        </div>
                      </TD>
                      <TD data-detail-secondary className="text-ink">{TYPE_LABEL[template.inspectionType]}</TD>
                      <TD data-detail-secondary className="text-right tabular-nums font-medium">{paramCount}</TD>
                      <TD className="whitespace-nowrap text-right">
                        {template.status === 'ACTIVE' ? (
                          <Badge variant="success" size="sm">Active</Badge>
                        ) : template.status === 'DRAFT' ? (
                          <Badge variant="neutral" size="sm">Draft</Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">Inactive</Badge>
                        )}
                      </TD>
                      <TD className="w-[1%] whitespace-nowrap text-right">
                        <RowActions>
                          {template.status === 'DRAFT' && (
                            <RowActionButton
                              label="Edit draft"
                              icon={<Edit />}
                              onClick={() => {
                                setTemplateToEdit(template)
                                setIsCreateOpen(true)
                              }}
                            />
                          )}
                          {(template.status === 'DRAFT' || template.status === 'INACTIVE') && (
                            <RowActionButton
                              label="Activate template"
                              icon={<CheckCircle2 />}
                              tone="primary"
                              disabled={isBusy}
                              onClick={() => void handleActivate(template)}
                            />
                          )}
                          {template.status === 'ACTIVE' && (
                            <RowActionButton
                              label="Deactivate template"
                              icon={<Archive />}
                              tone="destructive"
                              disabled={isBusy}
                              onClick={() => void handleDeactivate(template)}
                            />
                          )}
                        </RowActions>
                      </TD>
                    </TR>
                  )
                })
              )}
            </TBody>
          </Table>

          {pageData && (
            <TablePagination
              page={currentPage}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              count={templates.length}
              itemLabel="templates"
              pageSize={pageSize}
              onPageSizeChange={(sz) => {
                setPageSize(sz)
                setCurrentPage(0)
              }}
              onPageChange={(nextPage) => load(nextPage)}
            />
          )}
        </TableDetailLayout>

      </ListPageShell>

      <CreateInspectionTemplateModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false)
          setTemplateToEdit(null)
        }}
        onSuccess={() => load(currentPage)}
        templateToEdit={templateToEdit}
      />

    </>
  )
}

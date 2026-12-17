import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  ClipboardList,
  Edit,
  Eye,
  MoreHorizontal,
  Power,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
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
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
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

  useEffect(() => {
    if (openMenuId === null) return
    const handleOutside = () => setOpenMenuId(null)
    window.addEventListener('click', handleOutside)
    return () => window.removeEventListener('click', handleOutside)
  }, [openMenuId])

  const handleActivate = async (template: InspectionTemplate) => {
    setOpenMenuId(null)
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
    setOpenMenuId(null)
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

  const handleDelete = async (template: InspectionTemplate) => {
    setOpenMenuId(null)
    const ok = await confirmAction({
      title: 'Delete draft template?',
      description: `Draft template ${template.templateCode} will be permanently deleted.`,
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    setProcessingId(template.id)
    try {
      await qualityService.deleteDraftTemplate(template.id)
      toast.success(`Draft template ${template.templateCode} deleted`)
      load(currentPage)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete template.')
    } finally {
      setProcessingId(null)
    }
  }

  const openDetails = (template: InspectionTemplate) => {
    setOpenMenuId(null)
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

        <Table variant="list" bare className="overflow-visible" tableClassName="table-fixed">
        <THead>
          <tr>
            <TH className="w-[13%]">Code</TH>
            <TH className="w-[34%]">Item &amp; template</TH>
            <TH className="w-[15%]">Type</TH>
            <TH className="w-[11%] text-right">Parameters</TH>
            <TH className="w-[12%] pl-6">Status</TH>
            <TH className="w-[15%] text-right" aria-label="Actions" />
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
                    <TD className="text-ink">{TYPE_LABEL[template.inspectionType]}</TD>
                    <TD className="text-right tabular-nums font-medium">{paramCount}</TD>
                    <TD className="pl-6">
                      {template.status === 'ACTIVE' ? (
                        <Badge variant="success" size="sm">Active</Badge>
                      ) : template.status === 'DRAFT' ? (
                        <Badge variant="neutral" size="sm">Draft</Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">Inactive</Badge>
                      )}
                    </TD>
                    <TD className="px-3 text-right">
                      <div
                        className="relative inline-flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {template.status === 'DRAFT' && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleActivate(template)}
                          >
                            {isBusy ? '...' : 'Activate'}
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId(openMenuId === template.id ? null : template.id)
                          }
                          aria-label="Template actions"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-ink-subtle hover:border-hairline hover:bg-surface-2 hover:text-ink transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {openMenuId === template.id && (
                          <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-hairline-strong bg-surface-4 shadow-panel py-1 text-left">
                            <button
                              type="button"
                              onClick={() => openDetails(template)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                              View details
                            </button>
                            {template.status === 'DRAFT' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setTemplateToEdit(template)
                                    setIsCreateOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Edit className="h-3.5 w-3.5 text-ink-subtle" />
                                  Edit draft
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleActivate(template)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ink-subtle" />
                                  Activate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(template)}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete draft
                                </button>
                              </>
                            )}
                            {template.status === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => void handleDeactivate(template)}
                                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                              >
                                <Power className="h-3.5 w-3.5" />
                                Deactivate
                              </button>
                            )}
                          </div>
                        )}
                      </div>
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
    </>
  )
}

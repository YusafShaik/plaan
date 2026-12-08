import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Edit,
  Eye,
  Hash,
  Layers,
  MoreHorizontal,
  Package,
  Power,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TFoot,
  TR,
  TH,
  TD,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { NativeSelect } from '../../components/ui/NativeSelect'
import { Alert } from '../../components/ui/Alert'
import { CreateInspectionTemplateModal } from './CreateInspectionTemplateModal'
import { InspectionTemplateDetailsModal } from './InspectionTemplateDetailsModal'
import { qualityService } from '../../services/qualityService'
import { confirmAction, toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search templates..."
          />
          <NativeSelect
            dense
            className="w-auto min-w-[9rem]"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as InspectionType | '')}
          >
            <option value="">All types</option>
            <option value="INCOMING">Incoming</option>
            <option value="FINISHED_GOODS">Finished goods</option>
          </NativeSelect>
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((pill) => {
              const active = statusFilter === pill.value
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={cn(
                    'h-8 px-3 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-surface-3 text-ink border-hairline-strong'
                      : 'bg-surface-1 text-ink-subtle border-hairline hover:text-ink hover:bg-surface-2'
                  )}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Total templates',
            value: pageData?.totalElements ?? templates.length,
            hint: `${templates.length} shown on page`,
          },
          {
            label: 'Active',
            value: templates.filter((t) => t.status === 'ACTIVE').length,
            hint: 'In production QC',
            tone: 'success',
          },
          {
            label: 'Drafts',
            value: templates.filter((t) => t.status === 'DRAFT').length,
            hint: 'Awaiting activation',
            tone: templates.some((t) => t.status === 'DRAFT') ? 'warning' : 'default',
          },
          {
            label: 'Check parameters',
            value: templates.reduce(
              (s, t) => s + Number(t.parametersCount ?? t.parameters?.length ?? 0),
              0
            ),
            hint: 'Checks across page',
            tone: 'info',
          },
        ]}
      />

      <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
        <Table className="border-0 rounded-none overflow-visible" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[4%] text-center">#</TH>
              <TH icon={<Hash />} className="w-[12%]">Code</TH>
              <TH icon={<Package />} className="w-[32%]">Item &amp; template</TH>
              <TH icon={<ClipboardList />} className="w-[14%]">Type</TH>
              <TH icon={<Layers />} className="w-[11%] text-right">Parameters</TH>
              <TH icon={<Activity />} className="w-[12%] pl-6">Status</TH>
              <TH className="w-[15%] px-3 text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && templates.length === 0 ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center text-ink-subtle">
                  <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-2 text-ink" />
                  Loading templates...
                </TD>
              </TR>
            ) : templates.length === 0 ? (
              <TR>
                <TD colSpan={7} className="p-0">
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
              templates.map((template, idx) => {
                const isBusy = processingId === template.id
                const paramCount = template.parametersCount ?? template.parameters?.length ?? 0

                return (
                  <TR
                    key={template.id}
                    clickable
                    onClick={() => openDetails(template)}
                  >
                    <TD className="text-center font-mono text-xs text-ink-tertiary">
                      {currentPage * pageSize + idx + 1}
                    </TD>
                    <TD>
                      <span className="text-ref-link">{template.templateCode}</span>
                    </TD>
                    <TD>
                      <p className="truncate">
                        <span className="font-medium text-ink">{template.itemName}</span>
                        {template.templateName && (
                          <span className="ml-1.5 text-xs text-ink-subtle">
                            · {template.templateName}
                          </span>
                        )}
                      </p>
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
          {templates.length > 0 && (
            <TFoot>
              <tr>
                <td colSpan={4} className="text-ink-subtle">
                  Page summary · {templates.length} {templates.length === 1 ? 'template' : 'templates'}
                </td>
                <td className="text-right tabular-nums font-medium text-ink">
                  {templates.reduce(
                    (s, t) => s + Number(t.parametersCount ?? t.parameters?.length ?? 0),
                    0
                  )}
                </td>
                <td colSpan={2} />
              </tr>
            </TFoot>
          )}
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
      </div>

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
    </div>
  )
}

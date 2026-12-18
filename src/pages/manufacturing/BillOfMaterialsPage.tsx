import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Ban,
  Eye,
  Layers,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { PanelError, PanelLoading } from '../../components/ui/Panel'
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
import { manufacturingService } from '../../services/manufacturingService'
import { confirmAction, toast } from '../../lib/feedback'
import { formatQuantity } from '../../lib/format'
import { CreateBomModal } from './CreateBomModal'
import { BomDetailsModal } from './BomDetailsModal'
import type { Bom, BomStatus } from '../../types/manufacturing'
import type { PageResponse } from '../../types/masterData'

const BOM_STATUS_FILTERS: Array<{ id: BomStatus | ''; label: string }> = [
  { id: '', label: 'All' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'INACTIVE', label: 'Inactive' },
]

const STATUS_BADGE: Record<BomStatus, { variant: BadgeVariant; label: string }> = {
  ACTIVE: { variant: 'success', label: 'Active' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  INACTIVE: { variant: 'neutral', label: 'Inactive' },
}

export interface BillOfMaterialsPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
}

export function BillOfMaterialsPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
}: BillOfMaterialsPageProps = {}) {
  const [boms, setBoms] = useState<Bom[]>([])
  const [pageData, setPageData] = useState<PageResponse<Bom> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<BomStatus | ''>('')
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const isCreateModalOpen =
    controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsCreateModalOpen = setControlledModalOpen || setInternalModalOpen
  const [editingDraft, setEditingDraft] = useState<Bom | null>(null)
  const [selectedBom, setSelectedBom] = useState<Bom | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

  const menuContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadBoms = useCallback(
    (page = 0) => {
      manufacturingService
        .getBoms({
          search: search.trim() || undefined,
          status: statusFilter ? statusFilter : undefined,
          page,
          size: pageSize,
          sortBy: 'createdAt',
          direction: 'desc',
        })
        .then((res) => {
          setError(null)
          setBoms(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load bills of materials.')
          setIsLoading(false)
        })
    },
    [search, statusFilter, pageSize]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBoms(0)
    }, 0)
    return () => clearTimeout(timer)
  }, [loadBoms])

  const handleActivateBom = async (id: number) => {
    try {
      await manufacturingService.activateBom(id)
      loadBoms(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedBom(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to activate BOM')
    }
  }

  const handleDeactivateBom = async (id: number) => {
    const ok = await confirmAction({
      title: 'Deactivate this BOM?',
      description: 'It will no longer be available for new production orders.',
      confirmLabel: 'Deactivate BOM',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await manufacturingService.deactivateBom(id)
      loadBoms(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedBom(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to deactivate BOM')
    }
  }

  const handleDeleteDraftBom = async (id: number) => {
    const ok = await confirmAction({
      title: 'Delete draft BOM?',
      description: 'This draft bill of materials will be permanently deleted.',
      confirmLabel: 'Delete draft',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await manufacturingService.deleteDraftBom(id)
      loadBoms(currentPage)
      setIsDetailsModalOpen(false)
      setSelectedBom(null)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete draft BOM')
    }
  }

  const handleOpenEdit = (bom: Bom) => {
    setIsDetailsModalOpen(false)
    setSelectedBom(null)
    setEditingDraft(bom)
    setIsCreateModalOpen(true)
  }

  const handleCloneRevision = async (bom: Bom) => {
    try {
      const cloned = await manufacturingService.cloneBomRevision(bom.id)
      toast.success(`Cloned ${cloned.bomCode} (${cloned.revision || 'New revision'}) as Draft`)
      loadBoms(currentPage)
      setSelectedBom(cloned)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to clone BOM revision')
    }
  }

  const hasActiveFilters = Boolean(search.trim() || statusFilter)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search BOMs..."
          className="w-64 sm:w-72"
        />

        <FilterToolbar
          label="Status"
          options={BOM_STATUS_FILTERS}
          value={statusFilter}
          onChange={(id) => setStatusFilter(id as BomStatus | '')}
        />

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearAllFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="w-full" ref={menuContainerRef}>
        {isLoading && boms.length === 0 ? (
          <PanelLoading message="Loading bills of materials..." />
        ) : error ? (
          <PanelError
            message={error}
            onRetry={() => {
              setIsLoading(true)
              loadBoms(0)
            }}
          />
        ) : (
          <div className="space-y-5">
            <SummaryStrip
              items={[
                {
                  label: 'Total BOMs',
                  value: pageData?.totalElements ?? boms.length,
                  hint: `${boms.length} shown on page`,
                  info: 'Total bills of materials matching your active filters.',
                },
                {
                  label: 'Active (page)',
                  value: boms.filter((b) => b.status === 'ACTIVE').length,
                  hint: 'Ready for production',
                  info: 'Active BOM recipes on this page available for production orders.',
                  tone: 'success',
                },
                {
                  label: 'Drafts (page)',
                  value: boms.filter((b) => b.status === 'DRAFT').length,
                  hint: 'Pending activation',
                  info: 'Draft BOMs on this page not yet activated.',
                  tone: boms.some((b) => b.status === 'DRAFT') ? 'warning' : 'default',
                },
                {
                  label: 'Components (page)',
                  value: boms.reduce((s, b) => s + Number(b.totalComponents || 0), 0),
                  hint: 'Component lines on page',
                  info: 'Total raw material / sub-component line count across BOMs on this page.',
                  tone: 'info',
                },
              ]}
            />
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH className="w-[14%]">BOM code</TH>
                  <TH className="w-[34%]">Product</TH>
                  <TH className="w-[14%] text-right">Output qty</TH>
                  <TH className="w-[12%] text-right">Components</TH>
                  <TH className="w-[12%] pl-6">Status</TH>
                  <TH className="w-[14%] text-right" aria-label="Actions" />
                </tr>
              </THead>
              <TBody>
                {boms.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={6} className="p-0">
                      <TableEmptyState
                        icon={<Layers className="h-5 w-5" />}
                        title="No bills of materials found"
                        description={
                          hasActiveFilters
                            ? 'No bills of materials match your current search or status filter.'
                            : 'Define the materials and quantities required to manufacture a product using "+ Create BOM" above.'
                        }
                        action={
                          hasActiveFilters ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset filters
                            </Button>
                          ) : undefined
                        }
                      />
                    </TD>
                  </TR>
                ) : (
                  boms.map((bom) => {
                    const badge = STATUS_BADGE[bom.status] ?? {
                      variant: 'neutral',
                      label: bom.status,
                    }

                    return (
                      <TR
                        key={bom.id}
                        clickable
                        onClick={() => {
                          setOpenMenuId(null)
                          setSelectedBom(bom)
                          setIsDetailsModalOpen(true)
                        }}
                      >
                        <TD className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-ref-link">{bom.bomCode}</span>
                            <Badge variant="neutral" size="sm">
                              {bom.revision || 'Rev A'}
                            </Badge>
                          </div>
                        </TD>

                        <TD>
                          <p className="truncate">
                            <span className="font-medium text-ink">{bom.productName}</span>
                            <span className="ml-1.5 text-xs text-ink-subtle tabular-nums">
                              {bom.productCode}
                            </span>
                          </p>
                        </TD>

                        <TD className="text-right tabular-nums font-medium">
                          {formatQuantity(bom.outputQuantity)}{' '}
                          <span className="text-xs font-normal text-ink-subtle uppercase">
                            {bom.unitOfMeasure}
                          </span>
                        </TD>

                        <TD className="text-right tabular-nums font-medium">
                          {bom.totalComponents}
                        </TD>

                        <TD className="pl-6">
                          <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                        </TD>

                        <TD className="px-3 text-right whitespace-nowrap">
                          <div
                            className="relative inline-flex items-center justify-end gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {bom.status === 'DRAFT' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleActivateBom(bom.id)}
                                title="Activate BOM"
                              >
                                <PackageCheck className="h-3.5 w-3.5 text-ink-subtle" />
                                Activate
                              </Button>
                            )}

                            {bom.status === 'INACTIVE' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleActivateBom(bom.id)}
                                title="Reactivate BOM"
                              >
                                Reactivate
                              </Button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === bom.id ? null : bom.id))
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors"
                              aria-label="More BOM actions"
                              aria-expanded={openMenuId === bom.id}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {openMenuId === bom.id && (
                              <div className="absolute right-0 top-full z-40 mt-1 w-40 rounded-lg border border-hairline-strong bg-surface-4 py-1 shadow-panel text-left">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setSelectedBom(bom)
                                    setIsDetailsModalOpen(true)
                                  }}
                                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 text-ink-subtle" />
                                  View details
                                </button>
                                {bom.status === 'DRAFT' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        handleOpenEdit(bom)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                                      Edit draft
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null)
                                        handleDeleteDraftBom(bom.id)
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Delete draft
                                    </button>
                                  </>
                                )}
                                {bom.status === 'ACTIVE' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null)
                                      handleDeactivateBom(bom.id)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive-soft cursor-pointer"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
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
                count={boms.length}
                itemLabel="BOMs"
                pageSize={pageSize}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setCurrentPage(0)
                }}
                onPageChange={(nextPage) => {
                  setIsLoading(true)
                  loadBoms(nextPage)
                }}
              />
            )}
          </div>
        )}
      </div>

      <CreateBomModal
        isOpen={isCreateModalOpen}
        initialDraft={editingDraft}
        onClose={() => {
          setIsCreateModalOpen(false)
          setEditingDraft(null)
        }}
        onSuccess={() => {
          loadBoms(currentPage)
        }}
      />

      <BomDetailsModal
        isOpen={isDetailsModalOpen}
        bom={selectedBom}
        onClose={() => {
          setIsDetailsModalOpen(false)
          setSelectedBom(null)
        }}
        onEdit={handleOpenEdit}
        onActivate={handleActivateBom}
        onDeactivate={handleDeactivateBom}
        onDelete={handleDeleteDraftBom}
        onCloneRevision={handleCloneRevision}
        onSelectRevision={setSelectedBom}
      />
    </div>
  )
}

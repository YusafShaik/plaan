import { useEffect, useState, useCallback, useRef } from 'react'
import {
  Download,
  Layers,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Power,
  RotateCcw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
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
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { CreateItemModal } from './CreateItemModal'
import { CreateVariantsModal } from './CreateVariantsModal'
import { masterDataService } from '../../services/masterDataService'
import { downloadCsv, fetchAllForExport } from '../../lib/export'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type {
  Item,
  ItemType,
  CreateItemPayload,
  UpdateItemPayload,
  PageResponse,
  ItemSummary,
} from '../../types/masterData'

export interface ItemsPageProps {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
  showHeader?: boolean
}

export function ItemsPage({
  isModalOpen: controlledModalOpen,
  setIsModalOpen: setControlledModalOpen,
  showHeader = true,
}: ItemsPageProps = {}) {
  const [items, setItems] = useState<Item[]>([])
  const [itemTypes, setItemTypes] = useState<ItemType[]>([])
  const [summary, setSummary] = useState<ItemSummary | null>(null)
  const [pageData, setPageData] = useState<PageResponse<Item> | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [isExporting, setIsExporting] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all')
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all')
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null)
  const [variantsParent, setVariantsParent] = useState<Item | null>(null)
  const [itemToEdit, setItemToEdit] = useState<Item | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

  const actionMenuRef = useRef<HTMLDivElement>(null)

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setActiveMenuId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const loadItemTypes = useCallback(() => {
    masterDataService
      .getItemTypes()
      .then(setItemTypes)
      .catch((err) => console.error('Failed to load item types', err))
  }, [])

  const loadSummary = useCallback(() => {
    masterDataService
      .getSummary()
      .then(setSummary)
      .catch((err) => console.error('Failed to load item summary', err))
  }, [])

  const loadItems = useCallback(
    (page = 0) => {
      setIsLoading(true)
      setError(null)

      const typeId = selectedTypeFilter !== 'all' ? Number(selectedTypeFilter) : undefined
      const active =
        selectedStatusFilter === 'active'
          ? true
          : selectedStatusFilter === 'inactive'
          ? false
          : undefined

      masterDataService
        .getItems({
          search: search.trim() || undefined,
          typeId,
          active,
          page,
          size: pageSize,
        })
        .then((res) => {
          setItems(res.content)
          setPageData(res)
          setCurrentPage(res.page)
          setIsLoading(false)
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to load items.')
          setIsLoading(false)
        })
    },
    [search, selectedTypeFilter, selectedStatusFilter, pageSize]
  )

  useEffect(() => {
    loadItemTypes()
    loadSummary()
  }, [loadItemTypes, loadSummary])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadItems(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [loadItems])

  const handleCreateItem = async (payload: CreateItemPayload) => {
    await masterDataService.createItem(payload)
    loadItemTypes()
    loadSummary()
    loadItems(0)
  }

  const handleUpdateItem = async (id: number, payload: UpdateItemPayload) => {
    const updated = await masterDataService.updateItem(id, payload)
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)))
    loadItemTypes()
    loadSummary()
  }

  const handleToggleStatus = async (item: Item) => {
    try {
      const updated = await masterDataService.toggleStatus(item.id)
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update item status')
    } finally {
      setActiveMenuId(null)
    }
  }

  const { cursorIndex } = useTableCursor(items, undefined, isModalOpen)

  const handleExport = async () => {
    if (items.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const typeId = selectedTypeFilter !== 'all' ? Number(selectedTypeFilter) : undefined
      const active =
        selectedStatusFilter === 'active'
          ? true
          : selectedStatusFilter === 'inactive'
          ? false
          : undefined
      const all = await fetchAllForExport(
        (size) =>
          masterDataService.getItems({
            search: search.trim() || undefined,
            typeId,
            active,
            page: 0,
            size,
          }),
        pageData?.totalElements
      )
      downloadCsv(
        `plaan-items-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Item Code', 'Item Name', 'Type', 'Unit of Measure', 'Status', 'Description'],
        all.map((i) => [
          i.itemCode,
          i.name,
          i.itemType.name,
          i.unitOfMeasure,
          i.active ? 'Active' : 'Inactive',
          i.description || '',
        ])
      )
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to export items')
    } finally {
      setIsExporting(false)
    }
  }

  const hasActiveFilters = selectedTypeFilter !== 'all' || selectedStatusFilter !== 'all'

  const clearAllFilters = () => {
    setSelectedTypeFilter('all')
    setSelectedStatusFilter('all')
  }

  return (
    <div className="space-y-6">
      {showHeader && (
        <PageHeader
          title="Items"
          description="Manage materials, components and finished products."
          actions={
            <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add item
            </Button>
          }
        />
      )}

      <SummaryStrip
        items={[
          { label: 'Total items', value: summary?.totalItems ?? items.length },
          {
            label: 'Active',
            value: summary?.activeItems ?? items.filter((i) => i.active).length,
            tone:
              (summary?.activeItems ?? items.filter((i) => i.active).length) > 0
                ? 'success'
                : 'default',
          },
          {
            label: 'Inactive',
            value: summary?.inactiveItems ?? items.filter((i) => !i.active).length,
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, code, barcode, HSN..."
            className="w-64 sm:w-72"
          />

          <FilterToolbar
            label="Type"
            options={[
              { id: 'all', label: 'All types' },
              ...itemTypes.map((type) => ({ id: String(type.id), label: type.name })),
            ]}
            value={selectedTypeFilter}
            onChange={(v) => setSelectedTypeFilter(v)}
          />

          <FilterToolbar
            label="Status"
            options={[
              { id: 'all', label: 'All statuses' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
            ]}
            value={selectedStatusFilter}
            onChange={(v) => setSelectedStatusFilter(v)}
          />

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={clearAllFilters}>
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleExport}
          disabled={items.length === 0}
          className="ml-auto"
        >
          <Download className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="hidden sm:inline">Export</span>
        </Button>
      </div>

      <Table variant="list" bare tableClassName="table-fixed">
        <THead>
          <tr>
            <TH className="w-[18%]">Item code</TH>
            <TH className="w-[35%]">Item name</TH>
            <TH className="w-[19%]">Type</TH>
            <TH className="w-[10%]">UOM</TH>
            <TH className="w-[11%]">Status</TH>
            <TH className="w-[7%] text-right" aria-label="Actions" />
          </tr>
        </THead>
        <TBody>
          {isLoading ? (
            <TR>
              <TD colSpan={6} className="py-16 text-center text-ink-subtle font-normal">
                Loading items...
              </TD>
            </TR>
          ) : error ? (
            <TR>
              <TD colSpan={6} className="py-16 text-center text-destructive font-normal">
                {error}
              </TD>
            </TR>
          ) : items.length === 0 ? (
            <TR>
              <TD colSpan={6} className="p-0">
                <TableEmptyState
                  icon={<Package className="h-5 w-5" />}
                  title="No items found"
                  description={
                    search || selectedTypeFilter !== 'all' || selectedStatusFilter !== 'all'
                      ? 'Try clearing your filters or changing your search terms.'
                      : 'Create your first raw material, component, or finished product.'
                  }
                  action={
                    hasActiveFilters || search ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearch('')
                          clearAllFilters()
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset filters
                      </Button>
                    ) : (
                      <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        Add item
                      </Button>
                    )
                  }
                />
              </TD>
            </TR>
          ) : (
            items.map((item, idx) => (
              <TR
                key={item.id}
                clickable
                className={cn(
                  'group',
                  cursorIndex === idx && 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                )}
              >
                <TD className="text-ref text-ink">
                    {item.itemCode}
                  </TD>

                  <TD>
                    <p className="font-medium text-ink truncate">{item.name}</p>
                    {item.parentItemCode && (
                      <span className="block text-xs text-ref text-ink-subtle tabular-nums">
                        Variant of {item.parentItemCode}
                      </span>
                    )}
                    {!item.parentItemId && (item.variantCount ?? 0) > 0 && (
                      <span className="block text-xs text-ink-subtle tabular-nums">
                        {item.variantCount} variant{item.variantCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </TD>

                  <TD className="font-normal truncate">
                    {item.itemType.name}
                  </TD>

                  <TD className="font-normal">
                    <span className="text-ink">{item.unitOfMeasure}</span>
                    {item.alternateUnitOfMeasure && item.unitsPerAlternate != null && (
                      <span className="block text-xs text-ink-subtle tabular-nums">
                        1 {item.alternateUnitOfMeasure} = {item.unitsPerAlternate}{' '}
                        {item.unitOfMeasure}
                      </span>
                    )}
                    {(item.hsnCode || item.barcode || item.reorderLevel != null) && (
                      <span className="block text-xs text-ref text-ink-subtle tabular-nums">
                        {[
                          item.reorderLevel != null ? `Reorder <= ${item.reorderLevel}` : null,
                          item.hsnCode ? `HSN ${item.hsnCode}` : null,
                          item.barcode ? `BC ${item.barcode}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </TD>

                  <TD>
                    <Badge variant={item.active ? 'success' : 'neutral'} size="sm">
                      {item.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>

                  <TD className="text-right relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActiveMenuId(activeMenuId === item.id ? null : item.id)
                      }}
                      className="p-1 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                      title="More actions"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {activeMenuId === item.id && (
                      <div
                        ref={actionMenuRef}
                        className="absolute right-4 top-10 z-20 w-44 rounded-lg border border-hairline-strong bg-surface-4 p-1 shadow-panel animate-in fade-in-50 zoom-in-95 duration-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMenuId(null)
                            setItemToEdit(item)
                          }}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5 text-ink-subtle" />
                          <span>Edit details</span>
                        </button>
                        {!item.parentItemId && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveMenuId(null)
                              setVariantsParent(item)
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                          >
                            <Layers className="h-3.5 w-3.5 text-ink-subtle" />
                            <span>Generate variants</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-ink hover:bg-surface-2 cursor-pointer transition-colors"
                        >
                          <Power className="h-3.5 w-3.5 text-ink-subtle" />
                          <span>{item.active ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </div>
                    )}
                  </TD>
                </TR>
              ))
            )}
          </TBody>
      </Table>

      {pageData && (
        <TablePagination
          page={currentPage}
          totalPages={pageData.totalPages}
          totalElements={pageData.totalElements}
          count={items.length}
          itemLabel="items"
          pageSize={pageSize}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setCurrentPage(0)
          }}
          onPageChange={loadItems}
        />
      )}

      {/* 6. Modal for Adding New Item */}
      <CreateItemModal
        isOpen={isModalOpen || itemToEdit != null}
        onClose={() => {
          setIsModalOpen(false)
          setItemToEdit(null)
        }}
        itemTypes={itemTypes}
        itemToEdit={itemToEdit}
        onSubmit={handleCreateItem}
        onUpdate={handleUpdateItem}
      />

      <CreateVariantsModal
        isOpen={variantsParent != null}
        parentItem={variantsParent}
        onClose={() => setVariantsParent(null)}
        onSuccess={() => {
          loadItems(currentPage)
          loadSummary()
        }}
      />
    </div>
  )
}

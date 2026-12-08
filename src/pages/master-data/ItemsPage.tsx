import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import {
  Activity,
  Check,
  Download,
  Filter,
  Hash,
  Layers,
  MoreHorizontal,
  Package,
  Plus,
  Power,
  RotateCcw,
  Ruler,
  X,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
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
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [internalModalOpen, setInternalModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null)
  const [variantsParent, setVariantsParent] = useState<Item | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

  const filterRef = useRef<HTMLDivElement>(null)
  const actionMenuRef = useRef<HTMLDivElement>(null)

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false)
      }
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

  const selectedTypeName = useMemo(() => {
    if (selectedTypeFilter === 'all') return null
    const found = itemTypes.find((t) => String(t.id) === selectedTypeFilter)
    return found ? found.name : 'Unknown Type'
  }, [selectedTypeFilter, itemTypes])

  const hasActiveFilters = selectedTypeFilter !== 'all' || selectedStatusFilter !== 'all'

  const clearAllFilters = () => {
    setSelectedTypeFilter('all')
    setSelectedStatusFilter('all')
    setIsFilterOpen(false)
  }

  return (
    <div className="space-y-6">
      {/* 1. Optional Standalone Header (skipped when rendered inside MasterDataPage) */}
      {showHeader && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-headline text-ink">
              Items
            </h1>
            <p className="text-sm font-normal text-ink-subtle mt-1">
              Manage materials, components and finished products.
            </p>
          </div>

          <Button
            onClick={() => setIsModalOpen(true)}
            className="gap-2 bg-primary text-primary-foreground hover:opacity-90 font-medium px-4 py-2.5 rounded-md text-sm self-start sm:self-auto cursor-pointer"
          >
            <span>Add item</span>
          </Button>
        </div>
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

      {/* 3. Toolbar: Search + Filter on Left, Export on Right */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, code, barcode, HSN..."
          />

          {/* Filter Dropdown Button & Popover */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className={`h-8 w-8 flex items-center justify-center rounded-md border transition-colors cursor-pointer relative ${
                isFilterOpen || hasActiveFilters
                  ? 'border-primary bg-surface-2 text-ink'
                  : 'border-hairline bg-surface-1 text-ink-subtle hover:text-ink'
              }`}
              title="Filter by type or status"
            >
              <Filter className="h-3.5 w-3.5" />
              {hasActiveFilters && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
              )}
            </button>

            {isFilterOpen && (
              <div className="absolute left-0 top-full mt-2 z-30 w-72 rounded-lg border border-hairline-strong bg-surface-4 p-3.5 shadow-panel animate-in fade-in-50 zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
                  <span className="text-xs font-semibold text-ink-subtle uppercase tracking-wider">
                    Filter by
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-xs font-medium text-ink-subtle hover:text-ink flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                {/* Filter by Item Type */}
                <div className="py-2.5 border-b border-hairline">
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wider mb-2">
                    Item Type
                  </p>
                  <div className="max-h-44 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTypeFilter('all')
                        setIsFilterOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors cursor-pointer ${
                        selectedTypeFilter === 'all'
                          ? 'bg-surface-2 font-medium text-ink'
                          : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      <span>All Types</span>
                      {selectedTypeFilter === 'all' && (
                        <Check className="h-4 w-4 text-primary-hover" />
                      )}
                    </button>

                    {itemTypes.map((type) => (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => {
                          setSelectedTypeFilter(String(type.id))
                          setIsFilterOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors cursor-pointer ${
                          selectedTypeFilter === String(type.id)
                            ? 'bg-surface-2 font-medium text-ink'
                            : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                        }`}
                      >
                        <span className="truncate">{type.name}</span>
                        {selectedTypeFilter === String(type.id) && (
                          <Check className="h-4 w-4 text-primary-hover" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter by Status */}
                <div className="pt-2.5">
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wider mb-2">
                    Status
                  </p>
                  <div className="space-y-1">
                    {[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'active', label: 'Active Only' },
                      { value: 'inactive', label: 'Inactive Only' },
                    ].map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => {
                          setSelectedStatusFilter(s.value)
                          setIsFilterOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm transition-colors cursor-pointer ${
                          selectedStatusFilter === s.value
                            ? 'bg-surface-2 font-medium text-ink'
                            : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                        }`}
                      >
                        <span>{s.label}</span>
                        {selectedStatusFilter === s.value && (
                          <Check className="h-4 w-4 text-primary-hover" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {selectedTypeName && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-2.5 py-1 text-xs text-ink">
              <span className="text-ink-subtle">Type:</span>
              <span className="font-medium">{selectedTypeName}</span>
              <button
                type="button"
                onClick={() => setSelectedTypeFilter('all')}
                className="p-0.5 rounded-md hover:bg-surface-2 text-ink-subtle hover:text-ink cursor-pointer"
                title="Clear type filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {selectedStatusFilter !== 'all' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-2.5 py-1 text-xs text-ink">
              <span className="text-ink-subtle">Status:</span>
              <span className="font-medium">
                {selectedStatusFilter === 'active' ? 'Active' : 'Inactive'}
              </span>
              <button
                type="button"
                onClick={() => setSelectedStatusFilter('all')}
                className="p-0.5 rounded-md hover:bg-surface-2 text-ink-subtle hover:text-ink cursor-pointer"
                title="Clear status filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 text-xs text-ink-subtle hover:text-ink underline underline-offset-4 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={items.length === 0}
          className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-3 text-xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-ink-subtle" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>

      {/* 4. Clean Enterprise Data Table */}
      <div className="rounded-lg border border-hairline bg-surface-1 overflow-visible">
        <Table className="border-0 rounded-t-lg rounded-b-none overflow-visible" tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[4%] text-center">#</TH>
              <TH icon={<Hash />} className="w-[17%]">Item code</TH>
              <TH icon={<Package />} className="w-[33%]">Item name</TH>
              <TH icon={<Layers />} className="w-[18%]">Type</TH>
              <TH icon={<Ruler />} className="w-[10%]">UOM</TH>
              <TH icon={<Activity />} className="w-[11%]">Status</TH>
              <TH className="w-[7%] text-right" />
            </tr>
          </THead>
          <TBody>
            {isLoading ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center text-ink-subtle font-normal">
                  Loading items...
                </TD>
              </TR>
            ) : error ? (
              <TR>
                <TD colSpan={7} className="py-16 text-center text-destructive font-normal">
                  {error}
                </TD>
              </TR>
            ) : items.length === 0 ? (
              <TR>
                <TD colSpan={7} className="p-0">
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
                  <TD className="text-center font-mono text-xs text-ink-tertiary">
                    {currentPage * pageSize + idx + 1}
                  </TD>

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
                    {(item.hsnCode || item.barcode) && (
                      <span className="block text-xs text-ref text-ink-subtle tabular-nums">
                        {[item.hsnCode ? `HSN ${item.hsnCode}` : null, item.barcode ? `BC ${item.barcode}` : null]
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
          {items.length > 0 && (
            <TFoot>
              <tr>
                <td colSpan={7} className="text-ink-subtle">
                  Page summary · {items.length} {items.length === 1 ? 'item' : 'items'}
                </td>
              </tr>
            </TFoot>
          )}
        </Table>

        {/* 5. Pagination Bar */}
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
      </div>

      {/* 6. Modal for Adding New Item */}
      <CreateItemModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        itemTypes={itemTypes}
        onSubmit={handleCreateItem}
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

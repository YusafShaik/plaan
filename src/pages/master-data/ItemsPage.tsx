import { useEffect, useState, useCallback } from 'react'
import {
  Archive,
  ArchiveRestore,
  Download,
  Layers,
  Package,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  ScanLine,
} from 'lucide-react'
import { BarcodeLabelModal } from '../../components/ui/BarcodeLabelModal'
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal'
import { findItemByBarcode } from '../../lib/barcodeLookup'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { SearchInput } from '../../components/ui/Input'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Badge } from '../../components/ui/Badge'
import {
  Table,
  TableDetailLayout,
  THead,
  TBody,
  TR,
  TH,
  TD,
  RowActions,
  RowActionButton,
  TableEmptyState,
  TablePagination,
} from '../../components/ui/Table'
import { useTableCursor } from '../../hooks/useWorkspaceHotkeys'
import { useAuth } from '../../hooks/useAuth'
import { formatMoney } from '../../lib/format'
import { CreateItemModal } from './CreateItemModal'
import { CreateVariantsModal } from './CreateVariantsModal'
import { ItemDetailsDrawer } from './ItemDetailsDrawer'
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
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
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
  const [variantsParent, setVariantsParent] = useState<Item | null>(null)
  const [itemToEdit, setItemToEdit] = useState<Item | null>(null)
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [isScannerOpen, setIsScannerOpen] = useState(false)
  const [scannedBarcodeForNew, setScannedBarcodeForNew] = useState('')
  const [labelItem, setLabelItem] = useState<Item | null>(null)

  const isModalOpen = controlledModalOpen !== undefined ? controlledModalOpen : internalModalOpen
  const setIsModalOpen = setControlledModalOpen || setInternalModalOpen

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
    setSelectedItem((current) => (current?.id === id ? updated : current))
    loadItemTypes()
    loadSummary()
  }

  const handleBarcodeScan = async (code: string) => {
    try {
      const match = await findItemByBarcode(code, items)
      if (match) {
        setSearch(code)
        setItemToEdit(match)
      } else {
        toast.info(`No item with barcode “${code}” — add it now.`)
        setScannedBarcodeForNew(code)
        setIsModalOpen(true)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Barcode lookup failed.')
    }
  }

  const handleToggleStatus = async (item: Item) => {
    try {
      const updated = await masterDataService.toggleStatus(item.id)
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)))
      setSelectedItem((current) => (current?.id === updated.id ? updated : current))
      loadSummary()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update item status')
    }
  }

  const { cursorIndex } = useTableCursor(
    items,
    (item) => setSelectedItem(item),
    isModalOpen || Boolean(itemToEdit) || Boolean(selectedItem)
  )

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
        `mandren-items-${new Date().toISOString().slice(0, 10)}.csv`,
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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsScannerOpen(true)}
            title="Scan barcode with camera or scanner"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Scan
          </Button>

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

      <TableDetailLayout
        open={!!selectedItem}
        detail={
          <ItemDetailsDrawer
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            onEdit={(item) => setItemToEdit(item)}
            onShowLabel={(item) => setLabelItem(item)}
            onManageVariants={(item) => setVariantsParent(item)}
            onToggleStatus={handleToggleStatus}
          />
        }
      >
        <Table variant="list" bare tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[112px] whitespace-nowrap">Item code</TH>
              <TH>Item name</TH>
              <TH data-detail-secondary>Type</TH>
              <TH data-detail-secondary className="w-[96px]">UOM</TH>
              <TH data-detail-secondary className="w-[116px] text-right whitespace-nowrap">Price</TH>
              <TH className="w-[96px] text-right">Status</TH>
              <TH className="w-[164px] text-right" aria-label="Actions" />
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
                  selected={selectedItem?.id === item.id}
                  aria-expanded={selectedItem?.id === item.id}
                  onClick={() => setSelectedItem(item)}
                  className={cn(
                    'group',
                    cursorIndex === idx && 'bg-surface-2 ring-1 ring-inset ring-primary/40'
                  )}
                >
                  <TD className="whitespace-nowrap">
                    <span className="text-ref-link">{item.itemCode}</span>
                  </TD>

                    <TD className="min-w-0">
                      <p className="font-medium text-ink truncate">{item.name}</p>
                    </TD>

                    <TD data-detail-secondary className="font-normal truncate">
                      {item.itemType.name}
                    </TD>

                    <TD data-detail-secondary className="font-normal whitespace-nowrap text-ink">
                      {item.unitOfMeasure}
                    </TD>

                    <TD data-detail-secondary className="text-right tabular-nums whitespace-nowrap">
                      {item.sellingPrice != null ? (
                        <span className="font-medium text-ink">
                          {formatMoney(item.sellingPrice, currency)}
                        </span>
                      ) : (
                        <span className="text-ink-tertiary">—</span>
                      )}
                    </TD>

                    <TD className="whitespace-nowrap text-right">
                      <Badge variant={item.active ? 'success' : 'neutral'} size="sm">
                        {item.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TD>

                    <TD className="w-[1%] whitespace-nowrap text-right">
                      <RowActions>
                        <RowActionButton
                          label="Show QR / Barcode"
                          icon={<QrCode />}
                          onClick={() => setLabelItem(item)}
                        />
                        <RowActionButton
                          label="Edit details"
                          icon={<Pencil />}
                          onClick={() => setItemToEdit(item)}
                        />
                        {!item.parentItemId && (
                          <RowActionButton
                            label="Generate variants"
                            icon={<Layers />}
                            onClick={() => setVariantsParent(item)}
                          />
                        )}
                        <RowActionButton
                          label={item.active ? 'Deactivate item' : 'Activate item'}
                          icon={item.active ? <Archive /> : <ArchiveRestore />}
                          tone={item.active ? 'destructive' : 'success'}
                          onClick={() => handleToggleStatus(item)}
                        />
                      </RowActions>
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
      </TableDetailLayout>


      {/* 6. Modal for Adding New Item */}
      <CreateItemModal
        isOpen={isModalOpen || itemToEdit != null}
        onClose={() => {
          setIsModalOpen(false)
          setItemToEdit(null)
          setScannedBarcodeForNew('')
        }}
        itemTypes={itemTypes}
        itemToEdit={itemToEdit}
        initialBarcode={scannedBarcodeForNew}
        onSubmit={handleCreateItem}
        onUpdate={handleUpdateItem}
      />

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={(code) => void handleBarcodeScan(code)}
        title="Scan item barcode"
        subtitle="Find an existing item or register a new one from its barcode."
      />

      {labelItem && (
        <BarcodeLabelModal
          isOpen
          onClose={() => setLabelItem(null)}
          code={labelItem.barcode || labelItem.itemCode}
          itemName={labelItem.name}
          itemCode={labelItem.itemCode}
        />
      )}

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

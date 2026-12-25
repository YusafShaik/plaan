import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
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
import { Alert } from '../../components/ui/Alert'
import { CreatePriceListModal } from './CreatePriceListModal'
import { PriceListDetailsDrawer } from './PriceListDetailsDrawer'
import { masterDataService } from '../../services/masterDataService'
import { confirmAction, toast } from '../../lib/feedback'
import type { PriceList, PageResponse } from '../../types/masterData'

export function PriceListsPage({
  isModalOpen,
  setIsModalOpen,
}: {
  isModalOpen?: boolean
  setIsModalOpen?: (open: boolean) => void
} = {}) {
  const [rows, setRows] = useState<PriceList[]>([])
  const [pageData, setPageData] = useState<PageResponse<PriceList> | null>(null)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [internalOpen, setInternalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<PriceList | null>(null)
  const [selectedPriceList, setSelectedPriceList] = useState<PriceList | null>(null)
  const [detailRefreshKey, setDetailRefreshKey] = useState(0)

  const createOpen = isModalOpen !== undefined ? isModalOpen : internalOpen
  const setCreateOpen = setIsModalOpen || setInternalOpen

  const load = useCallback((p = page) => {
    setIsLoading(true)
    masterDataService
      .getPriceLists({ search: search.trim() || undefined, page: p, size: 10 })
      .then((res) => {
        setRows(res.content)
        setSelectedPriceList((current) =>
          current ? res.content.find((r) => r.id === current.id) ?? current : null
        )
        setPageData(res)
        setPage(p)
        setError(null)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load price lists')
      })
      .finally(() => setIsLoading(false))
  }, [page, search])

  useEffect(() => {
    const t = window.setTimeout(() => load(0), 180)
    return () => window.clearTimeout(t)
  }, [search]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleOpenEdit = (list: PriceList) => {
    setEditTarget(list)
    setCreateOpen(true)
  }

  const handleDelete = async (list: PriceList) => {
    const ok = await confirmAction({
      title: `Delete ${list.code}?`,
      description: 'Customers linked to this list will lose the assignment.',
      confirmLabel: 'Delete',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      await masterDataService.deletePriceList(list.id)
      setSelectedPriceList((current) => (current?.id === list.id ? null : current))
      toast.success('Price list deleted')
      load(page)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search price lists..."
          className="max-w-xs"
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => load(page)}
          disabled={isLoading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
        {!setIsModalOpen && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setEditTarget(null)
              setCreateOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add price list
          </Button>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <TableDetailLayout
        open={!!selectedPriceList}
        detail={
          <PriceListDetailsDrawer
            priceList={selectedPriceList}
            refreshKey={detailRefreshKey}
            onClose={() => setSelectedPriceList(null)}
            onEdit={handleOpenEdit}
            onDelete={(list) => void handleDelete(list)}
          />
        }
      >
        <Table variant="list" bare tableClassName="table-fixed">
          <THead>
            <tr>
              <TH className="w-[110px] whitespace-nowrap">Code</TH>
              <TH>Name</TH>
              <TH data-detail-secondary className="w-[80px] text-right">Items</TH>
              <TH className="w-[84px] text-right">Status</TH>
              <TH className="w-[108px] text-right" aria-label="Actions" />
            </tr>
          </THead>
          <TBody>
            {isLoading && rows.length === 0 ? (
              <TR>
                <TD colSpan={5} className="py-12 text-center text-ink-subtle">
                  Loading…
                </TD>
              </TR>
            ) : rows.length === 0 ? (
              <TR>
                <TD colSpan={5} className="p-0">
                  <TableEmptyState
                    title="No price lists"
                    description="Create a list and assign it to customers for default SO prices."
                  />
                </TD>
              </TR>
            ) : (
              rows.map((row) => (
                <TR
                  key={row.id}
                  clickable
                  selected={selectedPriceList?.id === row.id}
                  aria-expanded={selectedPriceList?.id === row.id}
                  className="group"
                  onClick={() => setSelectedPriceList(row)}
                >
                  <TD className="whitespace-nowrap">
                    <span className="text-ref-link">{row.code}</span>
                  </TD>
                  <TD className="font-medium text-ink truncate">{row.name}</TD>
                  <TD data-detail-secondary className="text-right tabular-nums">{row.itemsCount}</TD>
                  <TD className="whitespace-nowrap text-right">
                    <Badge variant={row.active ? 'success' : 'neutral'} size="sm">
                      {row.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>
                  <TD className="w-[1%] whitespace-nowrap text-right">
                    <RowActions>
                      <RowActionButton
                        label="Edit price list"
                        icon={<Pencil />}
                        onClick={() => handleOpenEdit(row)}
                      />
                      <RowActionButton
                        label="Delete price list"
                        icon={<Trash2 />}
                        tone="destructive"
                        onClick={() => void handleDelete(row)}
                      />
                    </RowActions>
                  </TD>
                </TR>
              ))
            )}
          </TBody>
        </Table>
        {pageData && pageData.totalPages > 1 && (
          <TablePagination
            page={page}
            pageSize={10}
            totalElements={pageData.totalElements}
            totalPages={pageData.totalPages}
            count={rows.length}
            onPageChange={(p) => load(p)}
          />
        )}
      </TableDetailLayout>


      <CreatePriceListModal
        isOpen={createOpen}
        onClose={() => {
          setCreateOpen(false)
          setEditTarget(null)
        }}
        onSuccess={() => {
          load(page)
          setDetailRefreshKey((k) => k + 1)
        }}
        priceListToEdit={editTarget}
      />
    </div>
  )
}

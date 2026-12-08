import { useCallback, useEffect, useState } from 'react'
import { Edit, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/Input'
import { Badge } from '../../components/ui/Badge'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState, TablePagination } from '../../components/ui/Table'
import { Alert } from '../../components/ui/Alert'
import { CreatePriceListModal } from './CreatePriceListModal'
import { masterDataService } from '../../services/masterDataService'
import { confirmAction, toast } from '../../lib/feedback'
import type { PriceList } from '../../types/masterData'
import type { PageResponse } from '../../types/masterData'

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

  const createOpen = isModalOpen !== undefined ? isModalOpen : internalOpen
  const setCreateOpen = setIsModalOpen || setInternalOpen

  const load = useCallback((p = page) => {
    setIsLoading(true)
    masterDataService
      .getPriceLists({ search: search.trim() || undefined, page: p, size: 10 })
      .then((res) => {
        setRows(res.content)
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

  useEffect(() => {
    load(page)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
          onChange={(e) => setSearch(e.target.value)}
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

      <div className="rounded-lg border border-hairline bg-surface-1 overflow-hidden">
        <Table>
          <THead>
            <tr>
              <TH>Code</TH>
              <TH>Name</TH>
              <TH className="text-right">Items</TH>
              <TH>Status</TH>
              <TH className="text-right">Actions</TH>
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
                  onClick={() => {
                    setEditTarget(row)
                    setCreateOpen(true)
                  }}
                >
                  <TD>
                    <span className="text-ref-link">{row.code}</span>
                  </TD>
                  <TD className="font-medium text-ink">{row.name}</TD>
                  <TD className="text-right tabular-nums">{row.itemsCount}</TD>
                  <TD>
                    <Badge variant={row.active ? 'success' : 'neutral'} size="sm">
                      {row.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TD>
                  <TD className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditTarget(row)
                          setCreateOpen(true)
                        }}
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="text-destructive"
                        onClick={() => void handleDelete(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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
      </div>

      <CreatePriceListModal
        isOpen={createOpen}
        onClose={() => {
          setCreateOpen(false)
          setEditTarget(null)
        }}
        onSuccess={() => load(page)}
        priceListToEdit={editTarget}
      />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Plus, Zap } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ContentCanvas } from '../../components/layout/ContentCanvas'
import { consumeNavIntent, onNavIntent } from '../../lib/navigate'
import { useCreateHotkey } from '../../hooks/useWorkspaceHotkeys'
import { useAuth } from '../../hooks/useAuth'
import { SalesOrdersPage } from './SalesOrdersPage'

export function SalesPage() {
  const { orgConfig } = useAuth()
  const [initialIntent] = useState(() => consumeNavIntent('sales'))
  const [navOpenId, setNavOpenId] = useState<number | undefined>(() => initialIntent?.openId)
  const [navFilter, setNavFilter] = useState<Record<string, string> | undefined>(
    () => initialIntent?.filter
  )
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(
    () => initialIntent?.action === 'create'
  )
  const [quickSale, setQuickSale] = useState(false)

  const showQuickSale =
    orgConfig?.flowPreset === 'RETAIL_GROCERY' ||
    orgConfig?.flowPolicies?.dispatchRequired === false

  useEffect(() => {
    return onNavIntent('sales', (detail) => {
      if (detail.filter) setNavFilter({ ...detail.filter })
      if (detail.openId) setNavOpenId(detail.openId)
      if (detail.action === 'create') {
        setQuickSale(false)
        setIsOrderModalOpen(true)
      }
    })
  }, [])

  useCreateHotkey(() => {
    setQuickSale(false)
    setIsOrderModalOpen(true)
  })

  const openOrder = () => {
    setQuickSale(false)
    setIsOrderModalOpen(true)
  }

  const openQuickSale = () => {
    setQuickSale(true)
    setIsOrderModalOpen(true)
  }

  return (
    <ContentCanvas className="space-y-5 pt-1">
      <PageHeader
        title="Sales"
        description={
          showQuickSale
            ? 'Customer orders, counter sales, and fulfillment.'
            : 'Customer orders and fulfillment.'
        }
        actions={
          <div className="flex items-center gap-2">
            {showQuickSale && (
              <Button variant="secondary" size="sm" onClick={openQuickSale}>
                <Zap className="h-3.5 w-3.5" />
                Quick sale
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={openOrder}>
              <Plus className="h-3.5 w-3.5" />
              New sales order
            </Button>
          </div>
        }
      />

      <SalesOrdersPage
        isModalOpen={isOrderModalOpen}
        setIsModalOpen={(open) => {
          setIsOrderModalOpen(open)
          if (!open) setQuickSale(false)
        }}
        initialFilter={navFilter}
        initialOpenId={navOpenId}
        quickSale={quickSale}
      />
    </ContentCanvas>
  )
}

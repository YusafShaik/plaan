import { useEffect, useState } from 'react'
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

  return (
    <ContentCanvas className="pt-1">
      {/* Single Mercury-style page title lives in SalesOrdersPage ListPageShell */}
      <SalesOrdersPage
        isModalOpen={isOrderModalOpen}
        setIsModalOpen={(open) => {
          setIsOrderModalOpen(open)
          if (!open) setQuickSale(false)
        }}
        initialFilter={navFilter}
        initialOpenId={navOpenId}
        quickSale={quickSale}
        showQuickSale={showQuickSale}
        onQuickSale={() => {
          setQuickSale(true)
          setIsOrderModalOpen(true)
        }}
      />
    </ContentCanvas>
  )
}

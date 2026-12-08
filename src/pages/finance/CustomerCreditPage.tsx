import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Calculator, CreditCard, RefreshCw, ShieldAlert } from 'lucide-react'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { SearchInput, Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Table, THead, TBody, TR, TH, TD, TableEmptyState } from '../../components/ui/Table'
import { orgConfigService } from '../../services/orgConfigService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import type { CustomerCreditSummary, CustomerInterestCharge } from '../../types/config'

export function CustomerCreditPage() {
  const { organization } = useAuth()
  const baseCurrency = organization?.baseCurrency || 'INR'

  const [search, setSearch] = useState('')
  const [summaries, setSummaries] = useState<CustomerCreditSummary[]>([])
  const [charges, setCharges] = useState<CustomerInterestCharge[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [editTarget, setEditTarget] = useState<CustomerCreditSummary | null>(null)
  const [creditLimit, setCreditLimit] = useState('')
  const [creditDays, setCreditDays] = useState('')
  const [interestRate, setInterestRate] = useState('')
  const [graceDays, setGraceDays] = useState('')
  const [enforcement, setEnforcement] = useState('WARN')
  const [isSaving, setIsSaving] = useState(false)

  const load = useCallback(() => {
    setIsLoading(true)
    Promise.all([
      orgConfigService.getCustomerCreditSummaries(search.trim() || undefined),
      orgConfigService.getInterestCharges(),
    ])
      .then(([sumRes, chRes]) => {
        setSummaries(sumRes)
        setCharges(chRes)
      })
      .catch(() => {})
      .finally(() => setIsLoading(false))
  }, [search])

  useEffect(() => {
    const t = window.setTimeout(load, 180)
    return () => window.clearTimeout(t)
  }, [load])

  const openEdit = (row: CustomerCreditSummary) => {
    setEditTarget(row)
    setCreditLimit(row.creditLimit != null ? String(row.creditLimit) : '')
    setCreditDays(row.creditDays != null ? String(row.creditDays) : '30')
    setInterestRate(row.interestRatePercent != null ? String(row.interestRatePercent) : '')
    setGraceDays(row.graceDays != null ? String(row.graceDays) : '0')
    setEnforcement(row.creditEnforcement || 'WARN')
  }

  const handleSaveCredit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editTarget) return
    setIsSaving(true)
    try {
      await orgConfigService.updateCustomerCredit(editTarget.customerId, {
        creditLimit: creditLimit.trim() ? Number(creditLimit) : undefined,
        creditDays: creditDays.trim() ? Number(creditDays) : undefined,
        interestRatePercent: interestRate.trim() ? Number(interestRate) : undefined,
        graceDays: graceDays.trim() ? Number(graceDays) : undefined,
        creditEnforcement: enforcement,
      })
      toast.success(`Updated credit terms for ${editTarget.customerName}`)
      setEditTarget(null)
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update credit terms.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleCalculateInterest = async (row: CustomerCreditSummary) => {
    try {
      const created = await orgConfigService.calculateInterest(row.customerId)
      toast.success(
        created.length > 0
          ? `Accrued interest on ${created.length} overdue invoice(s)`
          : 'No new overdue invoices eligible for interest'
      )
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to calculate interest.')
    }
  }

  const handleWaive = async (chargeId: number) => {
    try {
      await orgConfigService.waiveInterestCharge(chargeId)
      toast.success('Interest charge waived')
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to waive charge.')
    }
  }

  const totalLimit = summaries.reduce((s, r) => s + (r.creditLimit ?? 0), 0)
  const totalUsed = summaries.reduce((s, r) => s + (r.creditUsed ?? 0), 0)
  const overdueCount = summaries.reduce((s, r) => s + r.overdueInvoiceCount, 0)
  const totalInterest = summaries.reduce((s, r) => s + (r.accruedInterest ?? 0), 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search customer credit..."
        />
        <Button variant="secondary" size="sm" onClick={load}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <SummaryStrip
        variant="cards"
        items={[
          {
            label: 'Total credit limits',
            value: formatMoney(totalLimit, baseCurrency),
            hint: `${summaries.filter((s) => (s.creditLimit ?? 0) > 0).length} capped customers`,
          },
          {
            label: 'Total credit used',
            value: formatMoney(totalUsed, baseCurrency),
            tone: 'info',
            hint: 'Open orders + unpaid invoices',
          },
          {
            label: 'Overdue invoices',
            value: overdueCount,
            tone: overdueCount > 0 ? 'warning' : 'default',
            hint: 'Past credit due date',
          },
          {
            label: 'Accrued interest',
            value: formatMoney(totalInterest, baseCurrency),
            tone: totalInterest > 0 ? 'destructive' : 'default',
            hint: 'Unwaived overdue charges',
          },
        ]}
      />

      <div className="rounded-lg border border-hairline bg-surface-1">
        <Table variant="grid" className="border-0 rounded-none">
          <THead>
            <tr>
              <TH>Customer</TH>
              <TH className="text-right">Credit limit</TH>
              <TH className="text-right">Used</TH>
              <TH className="text-right">Available</TH>
              <TH>Terms / Interest</TH>
              <TH>Enforcement</TH>
              <TH className="text-right">Accrued int.</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {isLoading && summaries.length === 0 ? (
              <TR>
                <TD colSpan={8} className="py-10 text-center text-xs text-ink-subtle">
                  Loading customer credit ledger...
                </TD>
              </TR>
            ) : summaries.length === 0 ? (
              <TR>
                <TD colSpan={8} className="p-0">
                  <TableEmptyState
                    icon={<CreditCard className="h-5 w-5" />}
                    title="No customers found"
                    description="Create customers in Master Data to manage credit limits and overdue interest."
                  />
                </TD>
              </TR>
            ) : (
              summaries.map((row) => {
                const pct =
                  row.creditLimit && row.creditLimit > 0
                    ? Math.min(100, Math.round((row.creditUsed / row.creditLimit) * 100))
                    : 0
                const overLimit =
                  row.creditLimit != null && row.creditLimit > 0 && row.creditUsed > row.creditLimit

                return (
                  <TR key={row.customerId}>
                    <TD>
                      <div>
                        <p className="font-medium text-ink">{row.customerName}</p>
                        <p className="text-ref text-ink-subtle">{row.customerCode}</p>
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {row.creditLimit != null && row.creditLimit > 0
                        ? formatMoney(row.creditLimit, baseCurrency)
                        : 'Unlimited'}
                    </TD>
                    <TD className="text-right tabular-nums">
                      <div className="space-y-1">
                        <span className={cn(overLimit && 'text-destructive font-semibold')}>
                          {formatMoney(row.creditUsed, baseCurrency)}
                        </span>
                        {row.creditLimit != null && row.creditLimit > 0 && (
                          <div className="h-1.5 w-24 ml-auto rounded-full bg-surface-3 overflow-hidden">
                            <div
                              className={cn(
                                'h-full',
                                overLimit
                                  ? 'bg-destructive'
                                  : pct > 80
                                    ? 'bg-warning'
                                    : 'bg-primary'
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {row.availableCredit != null
                        ? formatMoney(row.availableCredit, baseCurrency)
                        : '—'}
                    </TD>
                    <TD className="text-xs text-ink-subtle tabular-nums">
                      {row.creditDays ?? 30}d
                      {row.interestRatePercent != null && row.interestRatePercent > 0
                        ? ` · ${row.interestRatePercent}% p.a.`
                        : ' · No interest'}
                    </TD>
                    <TD>
                      <Badge
                        size="sm"
                        variant={
                          row.creditEnforcement === 'BLOCK'
                            ? 'destructive'
                            : row.creditEnforcement === 'WARN'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {row.creditEnforcement || 'ORG DEFAULT'}
                      </Badge>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(row.accruedInterest, baseCurrency)}
                    </TD>
                    <TD className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(row)}>
                          Set limit
                        </Button>
                        {row.interestRatePercent != null && row.interestRatePercent > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleCalculateInterest(row)}
                            title="Calculate overdue interest"
                          >
                            <Calculator className="h-3.5 w-3.5" />
                            Interest
                          </Button>
                        )}
                      </div>
                    </TD>
                  </TR>
                )
              })
            )}
          </TBody>
        </Table>
      </div>

      {charges.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
            Overdue interest charges
          </h3>
          <div className="rounded-lg border border-hairline bg-surface-1">
            <Table variant="grid" className="border-0 rounded-none">
              <THead>
                <tr>
                  <TH>Customer</TH>
                  <TH>Invoice</TH>
                  <TH>As of</TH>
                  <TH className="text-right">Overdue days</TH>
                  <TH className="text-right">Principal</TH>
                  <TH className="text-right">Rate</TH>
                  <TH className="text-right">Interest</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Action</TH>
                </tr>
              </THead>
              <TBody>
                {charges.map((ch) => (
                  <TR key={ch.id}>
                    <TD>{ch.customerName}</TD>
                    <TD className="text-ref">{ch.invoiceNumber}</TD>
                    <TD className="tabular-nums text-xs">{formatShortDate(ch.asOfDate)}</TD>
                    <TD className="text-right tabular-nums">{ch.overdueDays}d</TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(ch.principalAmount, baseCurrency)}
                    </TD>
                    <TD className="text-right tabular-nums">{ch.ratePercent}%</TD>
                    <TD className="text-right tabular-nums font-medium">
                      {formatMoney(ch.interestAmount, baseCurrency)}
                    </TD>
                    <TD>
                      <Badge
                        size="sm"
                        variant={ch.status === 'WAIVED' ? 'neutral' : 'warning'}
                      >
                        {ch.status}
                      </Badge>
                    </TD>
                    <TD className="text-right">
                      {ch.status !== 'WAIVED' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleWaive(ch.id)}
                        >
                          Waive
                        </Button>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        className="!max-w-[520px]"
      >
        {editTarget && (
          <form onSubmit={handleSaveCredit} className="space-y-4">
            <ModalHeader
              title={`Credit terms · ${editTarget.customerName}`}
              subtitle="Configure credit ceiling, payment days, overdue interest rate, and order blocking."
              onClose={() => setEditTarget(null)}
              disabled={isSaving}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label={`Credit limit (${baseCurrency})`}
                type="number"
                step="0.01"
                min="0"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="Blank = unlimited"
              />
              <Select
                label="Order enforcement"
                value={enforcement}
                options={[
                  { value: 'NONE', label: 'No check' },
                  { value: 'WARN', label: 'Warn only' },
                  { value: 'BLOCK', label: 'Block over limit' },
                ]}
                onChange={setEnforcement}
              />
              <Input
                label="Credit days"
                type="number"
                min="0"
                value={creditDays}
                onChange={(e) => setCreditDays(e.target.value)}
              />
              <Input
                label="Overdue interest (% p.a.)"
                type="number"
                step="0.01"
                min="0"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder="e.g. 18"
              />
              <Input
                label="Grace days before interest"
                type="number"
                min="0"
                value={graceDays}
                onChange={(e) => setGraceDays(e.target.value)}
              />
              <div className="flex items-center gap-2 rounded-md border border-hairline bg-surface-1 px-3 py-2 text-xs text-ink-subtle">
                <ShieldAlert className="h-4 w-4 text-ink-subtle shrink-0" />
                <span>Used: {formatMoney(editTarget.creditUsed, baseCurrency)}</span>
              </div>
            </div>
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save credit terms'}
              </Button>
            </ModalFooter>
          </form>
        )}
      </Modal>
    </div>
  )
}

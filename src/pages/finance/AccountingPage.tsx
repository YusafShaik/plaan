import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BookOpen, Download, FileSpreadsheet, Plus, Scale, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { FilterToolbar } from '../../components/ui/FilterToolbar'
import { Input, SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import {
  Table,
  THead,
  TBody,
  TR,
  TH,
  TD,
  TableEmptyState,
} from '../../components/ui/Table'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import { formatMoney, formatShortDate } from '../../lib/format'
import { accountingService } from '../../services/accountingService'
import type {
  AccountLedgerResponse,
  BalanceSheetResponse,
  GlAccount,
  GlAccountType,
  JournalEntry,
  ProfitAndLossResponse,
  TrialBalanceResponse,
} from '../../types/accounting'

type SubView = 'journals' | 'coa' | 'statements'
type StatementKind = 'trial-balance' | 'profit-loss' | 'balance-sheet'

const TYPE_BADGE: Record<GlAccountType, BadgeVariant> = {
  ASSET: 'info',
  LIABILITY: 'warning',
  EQUITY: 'neutral',
  REVENUE: 'success',
  EXPENSE: 'destructive',
}

export interface AccountingPageProps {
  isJournalModalOpen: boolean
  setIsJournalModalOpen: (open: boolean) => void
}

export function AccountingPage({
  isJournalModalOpen,
  setIsJournalModalOpen,
}: AccountingPageProps) {
  const { organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'

  const today = new Date().toISOString().slice(0, 10)
  const monthStart = `${today.slice(0, 8)}01`

  const [subView, setSubView] = useState<SubView>('journals')
  const [statementKind, setStatementKind] = useState<StatementKind>('trial-balance')
  const [fromDate, setFromDate] = useState(monthStart)
  const [toDate, setToDate] = useState(today)
  const [search, setSearch] = useState('')

  const [accounts, setAccounts] = useState<GlAccount[]>([])
  const [journals, setJournals] = useState<JournalEntry[]>([])
  const [trialBalance, setTrialBalance] = useState<TrialBalanceResponse | null>(null)
  const [pnl, setPnl] = useState<ProfitAndLossResponse | null>(null)
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetResponse | null>(null)
  const [ledger, setLedger] = useState<AccountLedgerResponse | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Manual Journal form
  const [jvDate, setJvDate] = useState(today)
  const [jvNarration, setJvNarration] = useState('')
  const [jvLines, setJvLines] = useState<
    Array<{ id: string; glAccountId: string; debit: string; credit: string; memo: string }>
  >([
    { id: 'l1', glAccountId: '', debit: '', credit: '', memo: '' },
    { id: 'l2', glAccountId: '', debit: '', credit: '', memo: '' },
  ])
  const [isSavingJv, setIsSavingJv] = useState(false)

  // Create Account form
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false)
  const [acctCode, setAcctCode] = useState('')
  const [acctName, setAcctName] = useState('')
  const [acctType, setAcctType] = useState<GlAccountType>('EXPENSE')
  const [tallyName, setTallyName] = useState('')
  const [isSavingAcct, setIsSavingAcct] = useState(false)

  const loadAll = useCallback(() => {
    setError(null)
    setIsLoading(true)
    Promise.all([
      accountingService.getAccounts(),
      accountingService.getJournals(fromDate, toDate),
      accountingService.getTrialBalance(fromDate, toDate),
      accountingService.getProfitAndLoss(fromDate, toDate),
      accountingService.getBalanceSheet(toDate),
    ])
      .then(([coa, jvs, tb, pl, bs]) => {
        setAccounts(coa)
        setJournals(jvs)
        setTrialBalance(tb)
        setPnl(pl)
        setBalanceSheet(bs)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load General Ledger data.')
      })
      .finally(() => setIsLoading(false))
  }, [fromDate, toDate])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const openAccountLedger = async (accountId: number) => {
    try {
      const res = await accountingService.getAccountLedger(accountId, fromDate, toDate)
      setLedger(res)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load ledger')
    }
  }

  const handleSaveManualJv = async (e: FormEvent) => {
    e.preventDefault()
    const payloadLines = jvLines
      .filter((l) => l.glAccountId)
      .map((l) => ({
        glAccountId: Number(l.glAccountId),
        debitAmount: l.debit ? Number(l.debit) : 0,
        creditAmount: l.credit ? Number(l.credit) : 0,
        memo: l.memo.trim() || undefined,
      }))
    if (payloadLines.length < 2) {
      toast.error('Select at least two GL lines.')
      return
    }
    setIsSavingJv(true)
    try {
      await accountingService.createManualJournal({
        entryDate: jvDate,
        narration: jvNarration.trim() || undefined,
        lines: payloadLines,
      })
      toast.success('Journal entry posted')
      setIsJournalModalOpen(false)
      setJvNarration('')
      setJvLines([
        { id: `l1-${Date.now()}`, glAccountId: '', debit: '', credit: '', memo: '' },
        { id: `l2-${Date.now()}`, glAccountId: '', debit: '', credit: '', memo: '' },
      ])
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to post journal entry')
    } finally {
      setIsSavingJv(false)
    }
  }

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault()
    if (!acctCode.trim() || !acctName.trim()) {
      toast.error('Account code and name are required.')
      return
    }
    setIsSavingAcct(true)
    try {
      await accountingService.createAccount({
        accountCode: acctCode.trim(),
        name: acctName.trim(),
        accountType: acctType,
        tallyLedgerName: tallyName.trim() || undefined,
      })
      toast.success('GL account added')
      setIsAccountModalOpen(false)
      setAcctCode('')
      setAcctName('')
      setTallyName('')
      loadAll()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create GL account')
    } finally {
      setIsSavingAcct(false)
    }
  }

  const filteredJournals = journals.filter((j) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      j.entryNumber.toLowerCase().includes(q) ||
      (j.sourceRefNumber ?? '').toLowerCase().includes(q) ||
      (j.narration ?? '').toLowerCase().includes(q)
    )
  })

  const filteredAccounts = accounts.filter((a) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return a.accountCode.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
  })

  const totalDrJv = jvLines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCrJv = jvLines.reduce((s, l) => s + (Number(l.credit) || 0), 0)

  return (
    <>
      <ListPageShell
        toolbar={
          <>
            <FilterToolbar
              label="View"
              options={[
                { id: 'journals', label: 'Journal entries' },
                { id: 'coa', label: 'Chart of accounts' },
                { id: 'statements', label: 'Financial statements' },
              ]}
              value={subView}
              onChange={(v) => setSubView(v as SubView)}
            />
            {subView !== 'statements' && (
              <SearchInput
                placeholder={subView === 'journals' ? 'Search JV #, ref, narration' : 'Search account code or name'}
                value={search}
                onChange={setSearch}
                className="w-60"
              />
            )}
            <div className="flex items-center gap-2 ml-auto">
              <Input
                dense
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-36"
              />
              <span className="text-xs text-ink-tertiary">to</span>
              <Input
                dense
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-36"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void accountingService.downloadTallyXml(fromDate, toDate)}
              >
                <Download className="h-3.5 w-3.5" />
                Tally XML
              </Button>
              {subView === 'coa' && (
                <Button variant="secondary" size="sm" onClick={() => setIsAccountModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New account
                </Button>
              )}
            </div>
          </>
        }
        metrics={
          <SummaryStrip
            items={[
              {
                label: 'Posted journals',
                value: journals.length,
              },
              {
                label: 'Trial balance difference',
                value: formatMoney(trialBalance?.netDifference ?? 0, currency),
                tone: Math.abs(trialBalance?.netDifference ?? 0) < 0.01 ? 'success' : 'destructive',
              },
              {
                label: 'Period net profit',
                value: formatMoney(pnl?.netProfit ?? 0, currency),
                tone: (pnl?.netProfit ?? 0) >= 0 ? 'success' : 'warning',
              },
            ]}
          />
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="destructive">{error}</Alert>
          </div>
        )}

        {subView === 'journals' && (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Entry #</TH>
                <TH>Date</TH>
                <TH>Voucher</TH>
                <TH>Source ref</TH>
                <TH>Narration &amp; Lines</TH>
                <TH className="text-right">Debit / Credit</TH>
              </tr>
            </THead>
            <TBody>
              {isLoading ? (
                <TR>
                  <TD colSpan={6} className="py-10 text-center text-ink-tertiary">
                    Loading journal entries...
                  </TD>
                </TR>
              ) : filteredJournals.length === 0 ? (
                <TR className="hover:bg-transparent">
                  <TD colSpan={6} className="p-0">
                    <TableEmptyState
                      icon={<BookOpen className="h-5 w-5" />}
                      title="No journal entries in date range"
                      description="Posted invoices, receipts, payments, and inventory COGS movements automatically generate balanced double-entry journals."
                      action={
                        <Button variant="primary" size="sm" onClick={() => setIsJournalModalOpen(true)}>
                          <Plus className="h-3.5 w-3.5" />
                          Manual journal
                        </Button>
                      }
                    />
                  </TD>
                </TR>
              ) : (
                filteredJournals.map((jv) => (
                  <TR key={jv.id}>
                    <TD className="font-medium text-ink tabular-nums align-top">{jv.entryNumber}</TD>
                    <TD className="text-ink-subtle tabular-nums align-top">
                      {formatShortDate(jv.entryDate)}
                    </TD>
                    <TD className="align-top">
                      <Badge variant="neutral" size="sm">
                        {jv.voucherType}
                      </Badge>
                    </TD>
                    <TD className="text-ink-subtle tabular-nums align-top">
                      {jv.sourceRefNumber || jv.sourceType}
                    </TD>
                    <TD>
                      <p className="text-ink font-medium">{jv.narration || '—'}</p>
                      <div className="mt-1 space-y-0.5 text-[11.5px] text-ink-tertiary tabular-nums">
                        {jv.lines.map((l) => (
                          <div key={l.id} className="flex justify-between gap-4">
                            <span>
                              {l.accountCode} {l.accountName}
                              {l.partyName ? ` · ${l.partyName}` : ''}
                            </span>
                            <span>
                              {l.debitAmount > 0
                                ? `Dr ${formatMoney(l.debitAmount, currency)}`
                                : `Cr ${formatMoney(l.creditAmount, currency)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </TD>
                    <TD className="text-right font-medium text-ink tabular-nums align-top">
                      {formatMoney(jv.totalDebit, currency)}
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        )}

        {subView === 'coa' && (
          <Table variant="list" bare>
            <THead>
              <tr>
                <TH>Code</TH>
                <TH>Account name</TH>
                <TH>Type</TH>
                <TH>Tally ledger</TH>
                <TH aria-label="Actions" />
              </tr>
            </THead>
            <TBody>
              {filteredAccounts.map((a) => (
                <TR key={a.id} clickable onClick={() => void openAccountLedger(a.id)}>
                  <TD className="font-medium text-ink tabular-nums">{a.accountCode}</TD>
                  <TD className="text-ink">{a.name}</TD>
                  <TD>
                    <Badge variant={TYPE_BADGE[a.accountType]} size="sm">
                      {a.accountType}
                    </Badge>
                  </TD>
                  <TD className="text-ink-subtle">{a.tallyLedgerName || a.name}</TD>
                  <TD className="text-right">
                    <Button size="sm" variant="secondary">
                      View ledger
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}

        {subView === 'statements' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={statementKind === 'trial-balance' ? 'primary' : 'secondary'}
                onClick={() => setStatementKind('trial-balance')}
              >
                <Scale className="h-3.5 w-3.5" />
                Trial Balance
              </Button>
              <Button
                size="sm"
                variant={statementKind === 'profit-loss' ? 'primary' : 'secondary'}
                onClick={() => setStatementKind('profit-loss')}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Profit &amp; Loss
              </Button>
              <Button
                size="sm"
                variant={statementKind === 'balance-sheet' ? 'primary' : 'secondary'}
                onClick={() => setStatementKind('balance-sheet')}
              >
                Balance Sheet
              </Button>
            </div>

            {statementKind === 'trial-balance' && trialBalance && (
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Code</TH>
                    <TH>Account</TH>
                    <TH>Type</TH>
                    <TH className="text-right">Debit</TH>
                    <TH className="text-right">Credit</TH>
                  </tr>
                </THead>
                <TBody>
                  {trialBalance.rows.map((r) => (
                    <TR key={r.accountId} clickable onClick={() => void openAccountLedger(r.accountId)}>
                      <TD className="tabular-nums text-ink-subtle">{r.accountCode}</TD>
                      <TD className="text-ink font-medium">{r.accountName}</TD>
                      <TD>
                        <Badge variant={TYPE_BADGE[r.accountType]} size="sm">
                          {r.accountType}
                        </Badge>
                      </TD>
                      <TD className="text-right tabular-nums">{formatMoney(r.debit, currency)}</TD>
                      <TD className="text-right tabular-nums">{formatMoney(r.credit, currency)}</TD>
                    </TR>
                  ))}
                  <TR className="bg-surface-2/60 font-semibold">
                    <TD colSpan={3} className="text-ink">
                      Totals (Diff: {formatMoney(trialBalance.netDifference, currency)})
                    </TD>
                    <TD className="text-right tabular-nums">{formatMoney(trialBalance.totalDebit, currency)}</TD>
                    <TD className="text-right tabular-nums">{formatMoney(trialBalance.totalCredit, currency)}</TD>
                  </TR>
                </TBody>
              </Table>
            )}

            {statementKind === 'profit-loss' && pnl && (
              <div className="space-y-4 text-[13px]">
                <Table variant="list" bare>
                  <THead>
                    <tr>
                      <TH>Section / Account</TH>
                      <TH className="text-right">Amount</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {pnl.revenueLines.map((l) => (
                      <TR key={l.accountId}>
                        <TD className="text-ink">
                          {l.accountCode} {l.accountName}
                        </TD>
                        <TD className="text-right tabular-nums text-success font-medium">
                          {formatMoney(l.amount, currency)}
                        </TD>
                      </TR>
                    ))}
                    <TR className="bg-surface-2/50 font-semibold">
                      <TD>Total Revenue</TD>
                      <TD className="text-right tabular-nums">{formatMoney(pnl.totalRevenue, currency)}</TD>
                    </TR>
                    {pnl.cogsLines.map((l) => (
                      <TR key={l.accountId}>
                        <TD className="text-ink">
                          {l.accountCode} {l.accountName}
                        </TD>
                        <TD className="text-right tabular-nums text-ink-subtle">
                          ({formatMoney(l.amount, currency)})
                        </TD>
                      </TR>
                    ))}
                    <TR className="bg-surface-2/50 font-semibold">
                      <TD>Gross Profit</TD>
                      <TD className="text-right tabular-nums">{formatMoney(pnl.grossProfit, currency)}</TD>
                    </TR>
                    {pnl.operatingExpenseLines.map((l) => (
                      <TR key={l.accountId}>
                        <TD className="text-ink">
                          {l.accountCode} {l.accountName}
                        </TD>
                        <TD className="text-right tabular-nums text-ink-subtle">
                          ({formatMoney(l.amount, currency)})
                        </TD>
                      </TR>
                    ))}
                    <TR className="bg-surface-2/80 font-semibold">
                      <TD>Net Profit / (Loss)</TD>
                      <TD className="text-right tabular-nums">{formatMoney(pnl.netProfit, currency)}</TD>
                    </TR>
                  </TBody>
                </Table>
              </div>
            )}

            {statementKind === 'balance-sheet' && balanceSheet && (
              <Table variant="list" bare>
                <THead>
                  <tr>
                    <TH>Account (as of {formatShortDate(balanceSheet.asOfDate)})</TH>
                    <TH>Category</TH>
                    <TH className="text-right">Balance</TH>
                  </tr>
                </THead>
                <TBody>
                  {balanceSheet.assetLines.map((l) => (
                    <TR key={l.accountId}>
                      <TD className="text-ink">
                        {l.accountCode} {l.accountName}
                      </TD>
                      <TD>
                        <Badge variant="info" size="sm">Asset</Badge>
                      </TD>
                      <TD className="text-right tabular-nums">{formatMoney(l.balance, currency)}</TD>
                    </TR>
                  ))}
                  <TR className="bg-surface-2/50 font-semibold">
                    <TD colSpan={2}>Total Assets</TD>
                    <TD className="text-right tabular-nums">{formatMoney(balanceSheet.totalAssets, currency)}</TD>
                  </TR>
                  {balanceSheet.liabilityLines.map((l) => (
                    <TR key={l.accountId}>
                      <TD className="text-ink">
                        {l.accountCode} {l.accountName}
                      </TD>
                      <TD>
                        <Badge variant="warning" size="sm">Liability</Badge>
                      </TD>
                      <TD className="text-right tabular-nums">{formatMoney(l.balance, currency)}</TD>
                    </TR>
                  ))}
                  {balanceSheet.equityLines.map((l) => (
                    <TR key={l.accountId}>
                      <TD className="text-ink">
                        {l.accountCode} {l.accountName}
                      </TD>
                      <TD>
                        <Badge variant="neutral" size="sm">Equity</Badge>
                      </TD>
                      <TD className="text-right tabular-nums">{formatMoney(l.balance, currency)}</TD>
                    </TR>
                  ))}
                  <TR>
                    <TD className="text-ink">Current Period Retained Earnings</TD>
                    <TD>
                      <Badge variant="success" size="sm">Profit</Badge>
                    </TD>
                    <TD className="text-right tabular-nums">{formatMoney(balanceSheet.currentPeriodProfit, currency)}</TD>
                  </TR>
                  <TR className="bg-surface-2/80 font-semibold">
                    <TD colSpan={2}>Total Liabilities &amp; Equity</TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(balanceSheet.totalLiabilitiesAndEquity, currency)}
                    </TD>
                  </TR>
                </TBody>
              </Table>
            )}
          </div>
        )}
      </ListPageShell>

      <Modal
        isOpen={isJournalModalOpen}
        onClose={() => {
          if (!isSavingJv) setIsJournalModalOpen(false)
        }}
        className="!max-w-[680px] max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={handleSaveManualJv} className="space-y-4">
          <ModalHeader
            title="New Manual Journal Entry"
            subtitle="Total debits must equal total credits."
            onClose={() => setIsJournalModalOpen(false)}
            disabled={isSavingJv}
          />
          <div className="grid grid-cols-2 gap-3">
            <DateField label="Posting date" value={jvDate} onChange={(e) => setJvDate(e.target.value)} />
            <Input
              label="Narration"
              value={jvNarration}
              onChange={(e) => setJvNarration(e.target.value)}
              placeholder="Adjustment / accrual memo"
            />
          </div>
          <div className="space-y-2">
            {jvLines.map((line) => (
              <div key={line.id} className="grid grid-cols-[1.4fr_100px_100px_28px] gap-2 items-center">
                <Select
                  dense
                  searchable
                  value={line.glAccountId}
                  onChange={(v) =>
                    setJvLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, glAccountId: v } : x))
                    )
                  }
                  options={accounts.map((a) => ({
                    value: String(a.id),
                    label: a.name,
                    meta: a.accountCode,
                  }))}
                  placeholder="GL account"
                />
                <Input
                  dense
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.debit}
                  onChange={(e) =>
                    setJvLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, debit: e.target.value, credit: '' } : x))
                    )
                  }
                  placeholder="Debit"
                />
                <Input
                  dense
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.credit}
                  onChange={(e) =>
                    setJvLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, credit: e.target.value, debit: '' } : x))
                    )
                  }
                  placeholder="Credit"
                />
                {jvLines.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => setJvLines((prev) => prev.filter((x) => x.id !== line.id))}
                    className="p-1 text-ink-tertiary hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() =>
                  setJvLines((prev) => [
                    ...prev,
                    { id: `l-${Date.now()}`, glAccountId: '', debit: '', credit: '', memo: '' },
                  ])
                }
                className="text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                + Add line
              </button>
              <span className="text-xs tabular-nums text-ink-subtle">
                Dr {formatMoney(totalDrJv, currency)} · Cr {formatMoney(totalCrJv, currency)}
              </span>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsJournalModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingJv}>
              Post journal
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isAccountModalOpen}
        onClose={() => {
          if (!isSavingAcct) setIsAccountModalOpen(false)
        }}
        className="!max-w-[460px]"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <ModalHeader
            title="New GL Account"
            subtitle="Add a ledger to your Chart of Accounts."
            onClose={() => setIsAccountModalOpen(false)}
            disabled={isSavingAcct}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Account code"
              value={acctCode}
              onChange={(e) => setAcctCode(e.target.value)}
              placeholder="e.g. 5300"
            />
            <Select
              label="Account type"
              value={acctType}
              onChange={(v) => setAcctType(v as GlAccountType)}
              options={[
                { value: 'ASSET', label: 'Asset' },
                { value: 'LIABILITY', label: 'Liability' },
                { value: 'EQUITY', label: 'Equity' },
                { value: 'REVENUE', label: 'Revenue' },
                { value: 'EXPENSE', label: 'Expense' },
              ]}
            />
          </div>
          <Input
            label="Account name"
            value={acctName}
            onChange={(e) => setAcctName(e.target.value)}
            placeholder="e.g. Freight & Logistics"
          />
          <Input
            label="Tally ledger name (optional)"
            value={tallyName}
            onChange={(e) => setTallyName(e.target.value)}
            placeholder="Defaults to account name"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsAccountModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingAcct}>
              Save account
            </Button>
          </div>
        </form>
      </Modal>

      <Drawer isOpen={Boolean(ledger)} onClose={() => setLedger(null)} width="lg">
        {ledger && (
          <div className="space-y-5 p-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {ledger.accountCode} · {ledger.accountName}
                </h2>
                <p className="text-xs text-ink-subtle mt-0.5">
                  Ledger drill-down · Closing balance: {formatMoney(ledger.closingBalance, currency)}
                </p>
              </div>
              <DrawerCloseButton onClick={() => setLedger(null)} />
            </div>
            <Table variant="list" bare>
              <THead>
                <tr>
                  <TH>Date</TH>
                  <TH>Entry / Ref</TH>
                  <TH>Narration</TH>
                  <TH className="text-right">Debit</TH>
                  <TH className="text-right">Credit</TH>
                  <TH className="text-right">Balance</TH>
                </tr>
              </THead>
              <TBody>
                {ledger.entries.map((row, idx) => (
                  <TR key={`${row.journalEntryId}-${idx}`}>
                    <TD className="tabular-nums text-xs text-ink-subtle">
                      {formatShortDate(row.entryDate)}
                    </TD>
                    <TD className="tabular-nums text-xs font-medium text-ink">
                      {row.entryNumber}
                    </TD>
                    <TD className="text-xs text-ink-subtle">{row.narration || '—'}</TD>
                    <TD className="text-right tabular-nums text-xs">
                      {row.debitAmount > 0 ? formatMoney(row.debitAmount, currency) : '—'}
                    </TD>
                    <TD className="text-right tabular-nums text-xs">
                      {row.creditAmount > 0 ? formatMoney(row.creditAmount, currency) : '—'}
                    </TD>
                    <TD className="text-right tabular-nums text-xs font-medium text-ink">
                      {formatMoney(row.runningBalance, currency)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Drawer>
    </>
  )
}

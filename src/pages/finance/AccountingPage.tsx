import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BookOpen, ChevronRight, Download, Plus, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeVariant } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DateField } from '../../components/ui/DateField'
import { Drawer, DrawerCloseButton } from '../../components/ui/Drawer'
import { Input, SearchInput } from '../../components/ui/Input'
import { ListPageShell } from '../../components/ui/ListPageShell'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { SummaryStrip } from '../../components/ui/SummaryStrip'
import { UnderlineTabs } from '../../components/ui/Tabs'
import {
  Table,
  TableDetailLayout,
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
  const [selectedJournal, setSelectedJournal] = useState<JournalEntry | null>(null)

  const fmt = (amount: number) =>
    `${amount < 0 ? '-' : ''}${formatMoney(Math.abs(amount), currency)}`

  const summarizeAccounts = (
    lines: JournalEntry['lines'],
    side: 'debit' | 'credit'
  ): { primary: string; extra: number } => {
    const matching = lines.filter((l) =>
      side === 'debit' ? l.debitAmount > 0 : l.creditAmount > 0
    )
    if (matching.length === 0) return { primary: '—', extra: 0 }
    return { primary: matching[0].accountName, extra: matching.length - 1 }
  }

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
      (j.narration ?? '').toLowerCase().includes(q) ||
      j.lines.some(
        (l) =>
          l.accountName.toLowerCase().includes(q) ||
          l.accountCode.toLowerCase().includes(q)
      )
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
        stickyContent
        toolbar={
          <div className="w-full space-y-4">
            <UnderlineTabs
              items={[
                {
                  id: 'journals',
                  label: 'Journal entries',
                  count: journals.length > 0 ? journals.length : undefined,
                },
                { id: 'coa', label: 'Chart of accounts' },
                { id: 'statements', label: 'Financial statements' },
              ]}
              value={subView}
              onChange={(v) => setSubView(v as SubView)}
            />
            <div className="flex flex-wrap items-center gap-2">
              {subView !== 'statements' && (
                <SearchInput
                  placeholder={
                    subView === 'journals'
                      ? 'Search JV #, ref, account, narration'
                      : 'Search account code or name'
                  }
                  value={search}
                  onChange={setSearch}
                  className="w-64 sm:w-72"
                />
              )}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 ml-auto shrink-0">
                <div className="w-[142px] shrink-0">
                  <Input
                    dense
                    type="date"
                    aria-label="From date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>
                <span className="text-xs text-ink-tertiary shrink-0">to</span>
                <div className="w-[142px] shrink-0">
                  <Input
                    dense
                    type="date"
                    aria-label="To date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => void accountingService.downloadTallyXml(fromDate, toDate)}
                >
                  <Download className="h-3.5 w-3.5 text-ink-subtle" />
                  Tally XML
                </Button>
                {subView === 'coa' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="whitespace-nowrap shrink-0"
                    onClick={() => setIsAccountModalOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New account
                  </Button>
                )}
              </div>
            </div>
          </div>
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
                value: fmt(trialBalance?.netDifference ?? 0),
                tone: Math.abs(trialBalance?.netDifference ?? 0) < 0.01 ? 'success' : 'destructive',
              },
              {
                label: 'Period net profit',
                value: fmt(pnl?.netProfit ?? 0),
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
          <TableDetailLayout
            open={Boolean(selectedJournal)}
            detail={
              <Drawer
                isOpen={Boolean(selectedJournal)}
                onClose={() => setSelectedJournal(null)}
                width="md" recordKey={selectedJournal?.id} title={selectedJournal ? `Journal entry · ${selectedJournal.entryNumber}` : undefined}
              >
                {selectedJournal && (
                  <div className="space-y-6 pb-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral" size="sm">
                          {selectedJournal.voucherType}
                        </Badge>
                        {selectedJournal.status === 'REVERSED' && (
                          <Badge variant="destructive" size="sm">
                            Reversed
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="tabular-nums text-[26px] leading-[1.2] font-normal tracking-[-0.025em] text-ink">
                          {formatMoney(selectedJournal.totalDebit, currency)}
                        </h2>
                        <span className="tabular-nums text-[13px] text-ink-tertiary shrink-0">
                          {selectedJournal.entryNumber}
                        </span>
                      </div>
                      {selectedJournal.narration && (
                        <p className="text-[13.5px] text-ink-subtle">{selectedJournal.narration}</p>
                      )}
                    </div>

                    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-hairline/60 py-4 text-[13px]">
                      <div>
                        <dt className="text-[12px] text-ink-tertiary">Date</dt>
                        <dd className="mt-1 tabular-nums text-ink">
                          {formatShortDate(selectedJournal.entryDate)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] text-ink-tertiary">Source ref</dt>
                        <dd className="mt-1 tabular-nums text-ink">
                          {selectedJournal.sourceRefNumber || selectedJournal.sourceType}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] text-ink-tertiary">Status</dt>
                        <dd className="mt-1">
                          <Badge
                            variant={selectedJournal.status === 'POSTED' ? 'success' : 'destructive'}
                            size="sm"
                          >
                            {selectedJournal.status === 'POSTED' ? 'Posted' : 'Reversed'}
                          </Badge>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[12px] text-ink-tertiary">Posted by</dt>
                        <dd className="mt-1 text-ink truncate">
                          {selectedJournal.postedBy || 'System'}
                        </dd>
                      </div>
                    </dl>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[12.5px] font-medium text-ink-subtle">Line items</h3>
                        <span className="text-[12px] text-ink-tertiary tabular-nums">
                          {selectedJournal.lines.length}{' '}
                          {selectedJournal.lines.length === 1 ? 'line' : 'lines'}
                        </span>
                      </div>

                      <Table variant="list" bare>
                        <THead>
                          <tr>
                            <TH>Ledger account</TH>
                            <TH className="text-right w-[108px]">Debit</TH>
                            <TH className="text-right w-[108px]">Credit</TH>
                          </tr>
                        </THead>
                        <TBody>
                          {selectedJournal.lines.map((l) => (
                            <TR
                              key={l.id}
                              clickable
                              onClick={() => void openAccountLedger(l.glAccountId)}
                            >
                              <TD className="min-w-0">
                                <p className="text-ink font-medium truncate">
                                  {l.accountName}
                                </p>
                                <p className="text-[11.5px] text-ink-tertiary tabular-nums truncate">
                                  {l.accountCode}
                                  {l.partyName ? ` · ${l.partyName}` : ''}
                                  {l.memo ? ` · ${l.memo}` : ''}
                                </p>
                              </TD>
                              <TD className="text-right tabular-nums whitespace-nowrap">
                                {l.debitAmount > 0 ? formatMoney(l.debitAmount, currency) : ''}
                              </TD>
                              <TD className="text-right tabular-nums whitespace-nowrap">
                                {l.creditAmount > 0 ? formatMoney(l.creditAmount, currency) : ''}
                              </TD>
                            </TR>
                          ))}
                          <TR className="bg-surface-2/60 font-medium hover:bg-surface-2/60">
                            <TD className="text-ink-subtle">Total</TD>
                            <TD className="text-right tabular-nums text-ink whitespace-nowrap">
                              {formatMoney(selectedJournal.totalDebit, currency)}
                            </TD>
                            <TD className="text-right tabular-nums text-ink whitespace-nowrap">
                              {formatMoney(selectedJournal.totalCredit, currency)}
                            </TD>
                          </TR>
                        </TBody>
                      </Table>
                    </div>
                  </div>
                )}
              </Drawer>
            }
          >
            <Table variant="list" bare tableClassName="table-fixed">
              <THead>
                <tr>
                  <TH className="w-[100px] whitespace-nowrap">Entry #</TH>
                  <TH className="w-[116px] whitespace-nowrap">Date</TH>
                  <TH>Description</TH>
                  <TH data-detail-secondary className="w-[210px]">Debit ledger account</TH>
                  <TH data-detail-secondary className="w-[210px]">Credit ledger account</TH>
                  <TH className="w-[132px] text-right whitespace-nowrap">Amount</TH>
                  <TH className="w-[36px]" aria-label="Details" />
                </tr>
              </THead>
              <TBody>
                {isLoading ? (
                  <TR>
                    <TD colSpan={7} className="py-10 text-center text-ink-tertiary">
                      Loading journal entries...
                    </TD>
                  </TR>
                ) : filteredJournals.length === 0 ? (
                  <TR className="hover:bg-transparent">
                    <TD colSpan={7} className="p-0">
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
                  filteredJournals.map((jv) => {
                    const dr = summarizeAccounts(jv.lines, 'debit')
                    const cr = summarizeAccounts(jv.lines, 'credit')
                    return (
                      <TR
                        key={jv.id}
                        clickable selected={selectedJournal?.id === jv.id} aria-expanded={selectedJournal?.id === jv.id}
                        onClick={() => setSelectedJournal(jv)}
                        className="group"
                      >
                        <TD className="whitespace-nowrap">
                          <span className="text-ref-link">{jv.entryNumber}</span>
                        </TD>
                        <TD className="text-ink-subtle tabular-nums whitespace-nowrap">
                          {formatShortDate(jv.entryDate)}
                        </TD>
                        <TD className="min-w-0">
                          <p className="text-ink font-medium truncate">
                            {jv.narration || jv.sourceRefNumber || jv.sourceType}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-tertiary truncate">
                            <span>{jv.voucherType}</span>
                            {jv.sourceRefNumber && (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">{jv.sourceRefNumber}</span>
                              </>
                            )}
                          </div>
                        </TD>
                        <TD data-detail-secondary className="min-w-0">
                          <p className="text-ink truncate">{dr.primary}</p>
                          {dr.extra > 0 && (
                            <span className="text-[11.5px] text-ink-tertiary tabular-nums">
                              +{dr.extra} more
                            </span>
                          )}
                        </TD>
                        <TD data-detail-secondary className="min-w-0">
                          <p className="text-ink truncate">{cr.primary}</p>
                          {cr.extra > 0 && (
                            <span className="text-[11.5px] text-ink-tertiary tabular-nums">
                              +{cr.extra} more
                            </span>
                          )}
                        </TD>
                        <TD className="text-right font-medium text-ink tabular-nums whitespace-nowrap">
                          {formatMoney(jv.totalDebit, currency)}
                        </TD>
                        <TD className="text-right">
                          <ChevronRight className="h-4 w-4 text-ink-tertiary inline-block transition-transform group-hover:translate-x-0.5" />
                        </TD>
                      </TR>
                    )
                  })
                )}
              </TBody>
            </Table>
          </TableDetailLayout>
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
            <UnderlineTabs
              items={[
                { id: 'trial-balance', label: 'Trial balance' },
                { id: 'profit-loss', label: 'Profit & loss' },
                { id: 'balance-sheet', label: 'Balance sheet' },
              ]}
              value={statementKind}
              onChange={(id) => setStatementKind(id as StatementKind)}
            />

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
          <div className="space-y-5 pb-2">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[12px] text-ink-tertiary">Account ledger</span>
                <h2 className="mt-1 text-[20px] font-normal tracking-[-0.02em] text-ink">
                  {ledger.accountName}
                </h2>
                <p className="text-xs text-ink-subtle mt-1 tabular-nums">
                  {ledger.accountCode} · Closing balance: {fmt(ledger.closingBalance)}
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

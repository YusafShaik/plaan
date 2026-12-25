import { apiClient } from '../lib/api'
import type {
  AccountLedgerResponse,
  BalanceSheetResponse,
  CreateGlAccountPayload,
  CreateManualJournalPayload,
  GlAccount,
  JournalEntry,
  ProfitAndLossResponse,
  TrialBalanceResponse,
} from '../types/accounting'

export const accountingService = {
  getAccounts: async (): Promise<GlAccount[]> => {
    return apiClient<GlAccount[]>('/accounting/accounts')
  },

  createAccount: async (payload: CreateGlAccountPayload): Promise<GlAccount> => {
    return apiClient<GlAccount>('/accounting/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getAccountLedger: async (
    accountId: number,
    from?: string,
    to?: string
  ): Promise<AccountLedgerResponse> => {
    const q = new URLSearchParams()
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<AccountLedgerResponse>(`/accounting/accounts/${accountId}/ledger${qs}`)
  },

  getJournals: async (from?: string, to?: string): Promise<JournalEntry[]> => {
    const q = new URLSearchParams()
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<JournalEntry[]>(`/accounting/journals${qs}`)
  },

  createManualJournal: async (payload: CreateManualJournalPayload): Promise<JournalEntry> => {
    return apiClient<JournalEntry>('/accounting/journals', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  getTrialBalance: async (from?: string, to?: string): Promise<TrialBalanceResponse> => {
    const q = new URLSearchParams()
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<TrialBalanceResponse>(`/accounting/reports/trial-balance${qs}`)
  },

  getProfitAndLoss: async (from?: string, to?: string): Promise<ProfitAndLossResponse> => {
    const q = new URLSearchParams()
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    const qs = q.toString() ? `?${q.toString()}` : ''
    return apiClient<ProfitAndLossResponse>(`/accounting/reports/profit-loss${qs}`)
  },

  getBalanceSheet: async (asOf?: string): Promise<BalanceSheetResponse> => {
    const qs = asOf ? `?asOf=${asOf}` : ''
    return apiClient<BalanceSheetResponse>(`/accounting/reports/balance-sheet${qs}`)
  },

  downloadTallyXml: async (from?: string, to?: string): Promise<void> => {
    const q = new URLSearchParams()
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    const qs = q.toString() ? `?${q.toString()}` : ''
    const token = localStorage.getItem('plaan_token')
    const res = await fetch(`/api/v1/accounting/tally-xml${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (!res.ok) {
      throw new Error('Failed to export Tally Prime XML.')
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mandren-tally-vouchers-${new Date().toISOString().slice(0, 10)}.xml`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}

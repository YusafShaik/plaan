export type GlAccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'

export type JournalSourceType =
  | 'MANUAL'
  | 'SALES_INVOICE'
  | 'PURCHASE_INVOICE'
  | 'CUSTOMER_RECEIPT'
  | 'SUPPLIER_PAYMENT'
  | 'SALES_CREDIT_NOTE'
  | 'PURCHASE_DEBIT_NOTE'
  | 'EXPENSE'
  | 'GRN_RECEIPT'
  | 'WIP_ISSUE'
  | 'WIP_COMPLETION'
  | 'COGS_OUTBOUND'
  | 'MAINTENANCE_SPARE_ISSUE'

export interface GlAccount {
  id: number
  accountCode: string
  name: string
  accountType: GlAccountType
  subType: string | null
  parentId: number | null
  systemCode: string | null
  tallyLedgerName: string | null
  active: boolean
}

export interface CreateGlAccountPayload {
  accountCode: string
  name: string
  accountType: GlAccountType
  subType?: string
  parentId?: number
  tallyLedgerName?: string
}

export interface JournalEntryLine {
  id: number
  glAccountId: number
  accountCode: string
  accountName: string
  debitAmount: number
  creditAmount: number
  partyType: string | null
  partyId: number | null
  partyName: string | null
  costCenter: string | null
  memo: string | null
}

export interface JournalEntry {
  id: number
  entryNumber: string
  entryDate: string
  sourceType: JournalSourceType
  sourceId: number | null
  sourceRefNumber: string | null
  voucherType: string
  narration: string | null
  totalDebit: number
  totalCredit: number
  status: 'POSTED' | 'REVERSED'
  postedBy: string | null
  lines: JournalEntryLine[]
  createdAt: string
}

export interface CreateManualJournalPayload {
  entryDate: string
  narration?: string
  lines: Array<{
    glAccountId: number
    debitAmount?: number
    creditAmount?: number
    partyName?: string
    costCenter?: string
    memo?: string
  }>
}

export interface TrialBalanceResponse {
  fromDate: string
  toDate: string
  rows: Array<{
    accountId: number
    accountCode: string
    accountName: string
    accountType: GlAccountType
    debit: number
    credit: number
    netBalance: number
  }>
  totalDebit: number
  totalCredit: number
  netDifference: number
}

export interface ProfitAndLossResponse {
  fromDate: string
  toDate: string
  revenueLines: Array<{ accountId: number; accountCode: string; accountName: string; amount: number }>
  cogsLines: Array<{ accountId: number; accountCode: string; accountName: string; amount: number }>
  operatingExpenseLines: Array<{ accountId: number; accountCode: string; accountName: string; amount: number }>
  totalRevenue: number
  totalCogs: number
  grossProfit: number
  totalOperatingExpenses: number
  netProfit: number
}

export interface BalanceSheetResponse {
  asOfDate: string
  assetLines: Array<{ accountId: number; accountCode: string; accountName: string; balance: number }>
  liabilityLines: Array<{ accountId: number; accountCode: string; accountName: string; balance: number }>
  equityLines: Array<{ accountId: number; accountCode: string; accountName: string; balance: number }>
  currentPeriodProfit: number
  totalAssets: number
  totalLiabilities: number
  totalEquity: number
  totalLiabilitiesAndEquity: number
}

export interface AccountLedgerResponse {
  accountId: number
  accountCode: string
  accountName: string
  accountType: GlAccountType
  fromDate: string
  toDate: string
  totalDebit: number
  totalCredit: number
  closingBalance: number
  entries: Array<{
    journalEntryId: number
    entryNumber: string
    entryDate: string
    voucherType: string
    sourceRefNumber: string | null
    narration: string | null
    partyName: string | null
    debitAmount: number
    creditAmount: number
    runningBalance: number
  }>
}

import { apiClient } from '../lib/api'
import type { DashboardInvoiceDay, DashboardOverview } from '../types/dashboard'
import type { PageResponse } from '../types/masterData'

type InvoiceTotal = { invoiceDate: string; totalAmount: number }

async function loadInvoiceTotals(kind: 'sales' | 'purchase', from: string, to: string) {
  const totals = new Map<string, number>()
  for (let page = 0; ; page++) {
    const result = await apiClient<PageResponse<InvoiceTotal>>(
      `/finance/${kind}-invoices?status=POSTED&sortBy=invoiceDate&direction=desc&size=100&page=${page}`
    )
    for (const invoice of result.content) {
      if (invoice.invoiceDate < from) return totals
      if (invoice.invoiceDate <= to) {
        totals.set(invoice.invoiceDate, (totals.get(invoice.invoiceDate) ?? 0) + Number(invoice.totalAmount))
      }
    }
    if (result.last || !result.content.length) return totals
  }
}

export const dashboardService = {
  getOverview: () =>
    apiClient<DashboardOverview>('/dashboard/overview'),

  // Older dashboard responses can still provide daily activity through the invoice lists.
  async getInvoiceActivity(to: string): Promise<DashboardInvoiceDay[]> {
    const start = new Date(`${to}T00:00:00Z`)
    start.setUTCDate(start.getUTCDate() - 365)
    const from = start.toISOString().slice(0, 10)
    const [sales, purchases] = await Promise.all([
      loadInvoiceTotals('sales', from, to),
      loadInvoiceTotals('purchase', from, to),
    ])
    return Array.from(new Set([...sales.keys(), ...purchases.keys()]), (date) => ({
      date,
      salesInvoiced: sales.get(date) ?? 0,
      purchasesInvoiced: purchases.get(date) ?? 0,
    }))
  },
}

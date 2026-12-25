import { useEffect, useState } from 'react'
import { Check, Download, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { MandrenLogo, MandrenMark } from '../../components/ui/MandrenLogo'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'

interface VendorDashboard {
  organizationName: string
  supplierName: string
  supplierCode: string
  purchaseOrders: Array<{ id: number; orderNumber: string; orderDate: string; status: string; totalAmount: number }>
  rfqs: Array<{ id: number; rfqNumber: string; status: string; dueDate: string }>
}

interface CustomerDashboard {
  organizationName: string
  customerName: string
  customerCode: string
  quotations: Array<{ id: number; quotationNumber: string; quotationDate: string; status: string; totalAmount: number }>
  salesOrders: Array<{ id: number; orderNumber: string; orderDate: string; status: string; totalAmount: number }>
  dispatches: Array<{ id: number; dispatchNumber: string; dispatchDate: string; status: string; vehicleNumber: string; ewayBillNumber: string }>
  invoices: Array<{ id: number; invoiceNumber: string; invoiceDate: string; totalAmount: number; outstandingAmount: number; einvoiceStatus: string }>
}

export function ExternalPortalPage({ portalType }: { portalType: 'vendor' | 'customer' }) {
  const params = new URLSearchParams(window.location.search)
  const [token, setToken] = useState(params.get('token') || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [vendorData, setVendorData] = useState<VendorDashboard | null>(null)
  const [customerData, setCustomerData] = useState<CustomerDashboard | null>(null)

  const loadPortal = async (t: string) => {
    if (!t.trim()) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/v1/public/portal/${portalType}/dashboard`, {
        headers: { 'X-Portal-Token': t.trim() },
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message || 'Invalid or expired portal link')
      if (portalType === 'vendor') setVendorData(json.data)
      else setCustomerData(json.data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load portal')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (token) void loadPortal(token)
  }, [])

  const downloadInvoicePdf = async (id: number, invoiceNumber: string) => {
    try {
      const res = await fetch(`/api/v1/public/portal/customer/invoices/${id}/pdf`, {
        headers: { 'X-Portal-Token': token.trim() },
      })
      if (!res.ok) throw new Error('Failed to download invoice PDF')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoiceNumber || `invoice-${id}`}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'PDF download failed')
    }
  }

  const respondQuotation = async (id: number, accept: boolean) => {
    try {
      const res = await fetch(`/api/v1/public/portal/customer/quotations/${id}/respond?accept=${accept}`, {
        method: 'POST',
        headers: { 'X-Portal-Token': token.trim() },
      })
      if (!res.ok) throw new Error('Failed to update quotation')
      await loadPortal(token)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed')
    }
  }

  const orgName = vendorData?.organizationName || customerData?.organizationName
  const partyLabel = vendorData
    ? `${vendorData.supplierName} (${vendorData.supplierCode})`
    : customerData
      ? `${customerData.customerName} (${customerData.customerCode})`
      : portalType === 'vendor'
        ? 'Vendor Self-Service Portal'
        : 'Customer Self-Service Portal'

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-hairline bg-surface-0 px-6 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 text-[16px] font-medium text-ink">
              {orgName ? <><MandrenMark className="h-4" /><span className="truncate">{orgName}</span></> : <MandrenLogo />}
            </h1>
            <p className="mt-1 text-[13px] text-ink-subtle">{partyLabel}</p>
          </div>
          <Badge variant="neutral" size="sm">
            {portalType === 'vendor' ? 'Vendor Portal' : 'Customer Portal'}
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-6">
        {!vendorData && !customerData && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void loadPortal(token)
            }}
            className="mx-auto max-w-md rounded-lg border border-hairline bg-surface-0 p-5 space-y-3"
          >
            <h2 className="text-[15px] font-medium text-ink">Enter Portal Access Token</h2>
            <Input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste your secure portal token"
            />
            <Button type="submit" variant="primary" size="sm" disabled={loading || !token.trim()}>
              {loading ? 'Loading...' : 'Open Portal'}
            </Button>
          </form>
        )}

        {error && <Alert variant="destructive">{error}</Alert>}

        {vendorData && (
          <>
            <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-3">
              <h2 className="text-[15px] font-medium text-ink">Issued Purchase Orders</h2>
              <Table>
                <THead>
                  <TR>
                    <TH>PO Number</TH>
                    <TH>Date</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Total</TH>
                  </TR>
                </THead>
                <TBody>
                  {vendorData.purchaseOrders.map((po) => (
                    <TR key={po.id}>
                      <TD className="font-mono text-[13px]">{po.orderNumber}</TD>
                      <TD>{po.orderDate}</TD>
                      <TD><Badge variant="neutral" size="sm">{po.status}</Badge></TD>
                      <TD className="text-right tabular-nums">{po.totalAmount.toLocaleString()}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>

            <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-3">
              <h2 className="text-[15px] font-medium text-ink">Open RFQs</h2>
              <Table>
                <THead>
                  <TR>
                    <TH>RFQ Number</TH>
                    <TH>Due Date</TH>
                    <TH>Status</TH>
                  </TR>
                </THead>
                <TBody>
                  {vendorData.rfqs.map((r) => (
                    <TR key={r.id}>
                      <TD className="font-mono text-[13px]">{r.rfqNumber}</TD>
                      <TD>{r.dueDate || '—'}</TD>
                      <TD><Badge variant="neutral" size="sm">{r.status}</Badge></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        )}

        {customerData && (
          <>
            <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-3">
              <h2 className="text-[15px] font-medium text-ink">Quotations</h2>
              <Table>
                <THead>
                  <TR>
                    <TH>Quotation</TH>
                    <TH>Date</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Total</TH>
                    <TH className="text-right">Action</TH>
                  </TR>
                </THead>
                <TBody>
                  {customerData.quotations.map((q) => (
                    <TR key={q.id}>
                      <TD className="font-mono text-[13px]">{q.quotationNumber}</TD>
                      <TD>{q.quotationDate}</TD>
                      <TD><Badge variant="neutral" size="sm">{q.status}</Badge></TD>
                      <TD className="text-right tabular-nums">{q.totalAmount.toLocaleString()}</TD>
                      <TD className="text-right">
                        {q.status === 'SENT' && (
                          <div className="inline-flex gap-1.5">
                            <Button size="sm" variant="primary" onClick={() => void respondQuotation(q.id, true)}>
                              <Check className="h-3.5 w-3.5" /> Accept
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => void respondQuotation(q.id, false)}>
                              <X className="h-3.5 w-3.5" /> Reject
                            </Button>
                          </div>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>

            <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-3">
              <h2 className="text-[15px] font-medium text-ink">Dispatches & e-Way Bills</h2>
              <Table>
                <THead>
                  <TR>
                    <TH>Dispatch</TH>
                    <TH>Date</TH>
                    <TH>Vehicle</TH>
                    <TH>e-Way Bill</TH>
                    <TH>Status</TH>
                  </TR>
                </THead>
                <TBody>
                  {customerData.dispatches.map((d) => (
                    <TR key={d.id}>
                      <TD className="font-mono text-[13px]">{d.dispatchNumber}</TD>
                      <TD>{d.dispatchDate}</TD>
                      <TD>{d.vehicleNumber || '—'}</TD>
                      <TD className="font-mono text-[12px]">{d.ewayBillNumber || '—'}</TD>
                      <TD><Badge variant="neutral" size="sm">{d.status}</Badge></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>

            <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-3">
              <h2 className="text-[15px] font-medium text-ink">GST Invoices</h2>
              <Table>
                <THead>
                  <TR>
                    <TH>Invoice</TH>
                    <TH>Date</TH>
                    <TH className="text-right">Total</TH>
                    <TH className="text-right">Outstanding</TH>
                    <TH className="text-right">PDF</TH>
                  </TR>
                </THead>
                <TBody>
                  {customerData.invoices.map((inv) => (
                    <TR key={inv.id}>
                      <TD className="font-mono text-[13px]">{inv.invoiceNumber}</TD>
                      <TD>{inv.invoiceDate}</TD>
                      <TD className="text-right tabular-nums">{inv.totalAmount.toLocaleString()}</TD>
                      <TD className="text-right tabular-nums">{inv.outstandingAmount.toLocaleString()}</TD>
                      <TD className="text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void downloadInvoicePdf(inv.id, inv.invoiceNumber)}
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

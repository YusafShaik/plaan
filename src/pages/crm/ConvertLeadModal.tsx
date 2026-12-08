import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { crmService } from '../../services/crmService'
import { masterDataService } from '../../services/masterDataService'
import { toast } from '../../lib/feedback'
import type { Customer, Item, Warehouse } from '../../types/masterData'
import type { Lead } from '../../types/crm'

interface SoRow {
  rowId: string
  itemId: string
  labelHint?: string
  orderedQuantity: string
  unitPrice: string
}

export interface ConvertLeadModalProps {
  isOpen: boolean
  lead: Lead | null
  onClose: () => void
  onConverted: (lead: Lead) => void
}

export function ConvertLeadModal({
  isOpen,
  lead,
  onClose,
  onConverted,
}: ConvertLeadModalProps) {
  const [mode, setMode] = useState<'CREATE_NEW' | 'LINK_EXISTING'>('CREATE_NEW')
  const [existingCustomerId, setExistingCustomerId] = useState('')
  const [duplicateMatches, setDuplicateMatches] = useState<Customer[]>([])

  const [customers, setCustomers] = useState<Customer[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<Item[]>([])

  const [customerName, setCustomerName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [taxId, setTaxId] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [shippingAddress, setShippingAddress] = useState('')

  const [createSalesOrder, setCreateSalesOrder] = useState(false)
  const [dispatchWarehouseId, setDispatchWarehouseId] = useState('')
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0])
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')
  const [salesOrderNotes, setSalesOrderNotes] = useState('')
  const [soRows, setSoRows] = useState<SoRow[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !lead) return
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setError(null)
      setMode('CREATE_NEW')
      setExistingCustomerId('')
      setCustomerName(lead.companyName)
      setContactPerson(lead.contactPerson || '')
      setPhone(lead.phone || '')
      setEmail(lead.email || '')
      setTaxId(lead.taxId || '')
      setBillingAddress(lead.billingAddress || '')
      setShippingAddress(lead.shippingAddress || '')
      setOrderDate(new Date().toISOString().split('T')[0])
      setExpectedDeliveryDate(lead.expectedCloseDate || '')
      setSalesOrderNotes(lead.notes || '')

      const prefilled = (lead.items || []).map((li, idx) => ({
        rowId: `so-${idx}`,
        itemId: li.itemId ? String(li.itemId) : '',
        labelHint: li.itemId ? undefined : li.itemDescription,
        orderedQuantity: String(li.estimatedQuantity),
        unitPrice: String(li.targetUnitPrice ?? 0),
      }))
      setSoRows(prefilled)
      setCreateSalesOrder(prefilled.some((r) => Boolean(r.itemId)))
    })

    Promise.all([
      masterDataService.getCustomers({ active: true, size: 200 }),
      masterDataService.getWarehouses({ active: true, size: 100 }),
      masterDataService.getItems({ active: true, size: 300 }),
      masterDataService.getCustomers({
        search: lead.taxId || lead.companyName,
        active: true,
        size: 5,
      }),
    ])
      .then(([custRes, whRes, itemRes, dupRes]) => {
        if (!active) return
        setCustomers(custRes.content)
        setWarehouses(whRes.content)
        setItems(itemRes.content)
        setDuplicateMatches(dupRes.content)
        if (whRes.content.length === 1) {
          setDispatchWarehouseId(String(whRes.content[0].id))
        } else {
          setDispatchWarehouseId('')
        }
      })
      .catch(() => {
        if (active) setError('Failed to load customers, warehouses, or items.')
      })

    return () => {
      active = false
    }
  }, [isOpen, lead])

  const customerOptions = useMemo(
    () =>
      customers.map((c) => ({
        value: String(c.id),
        label: `${c.customerCode} · ${c.name}`,
        meta: c.taxId || c.email || c.phone,
      })),
    [customers]
  )

  const warehouseOptions = useMemo(
    () =>
      warehouses.map((w) => ({
        value: String(w.id),
        label: `${w.warehouseCode} · ${w.name}`,
      })),
    [warehouses]
  )

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: `${it.itemCode} · ${it.name}`,
        meta: it.unitOfMeasure,
      })),
    [items]
  )

  if (!lead) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (mode === 'LINK_EXISTING' && !existingCustomerId) {
      setError('Select an existing customer to link.')
      return
    }
    if (mode === 'CREATE_NEW' && !customerName.trim()) {
      setError('Customer name is required.')
      return
    }

    const parsedSoItems: Array<{ itemId: number; orderedQuantity: number; unitPrice: number }> = []
    if (createSalesOrder) {
      if (!dispatchWarehouseId) {
        setError('Select a dispatch warehouse for the draft sales order.')
        return
      }
      if (soRows.length === 0) {
        setError('Add at least one catalog item for the draft sales order.')
        return
      }
      for (const row of soRows) {
        const qty = Number(row.orderedQuantity)
        const price = Number(row.unitPrice)
        if (!row.itemId) {
          setError('Map every sales order line to a catalog SKU (or remove unlisted lines).')
          return
        }
        if (!Number.isFinite(qty) || qty <= 0) {
          setError('Sales order quantity must be greater than zero.')
          return
        }
        if (!Number.isFinite(price) || price < 0) {
          setError('Unit price cannot be negative.')
          return
        }
        parsedSoItems.push({
          itemId: Number(row.itemId),
          orderedQuantity: qty,
          unitPrice: price,
        })
      }
    }

    setIsSubmitting(true)
    try {
      const updated = await crmService.convertLead(lead.id, {
        mode,
        existingCustomerId: mode === 'LINK_EXISTING' ? Number(existingCustomerId) : undefined,
        customerName: mode === 'CREATE_NEW' ? customerName.trim() : undefined,
        contactPerson: mode === 'CREATE_NEW' ? contactPerson.trim() || undefined : undefined,
        phone: mode === 'CREATE_NEW' ? phone.trim() || undefined : undefined,
        email: mode === 'CREATE_NEW' ? email.trim() || undefined : undefined,
        taxId: mode === 'CREATE_NEW' ? taxId.trim() || undefined : undefined,
        billingAddress: mode === 'CREATE_NEW' ? billingAddress.trim() || undefined : undefined,
        shippingAddress: mode === 'CREATE_NEW' ? shippingAddress.trim() || undefined : undefined,
        createSalesOrder,
        dispatchWarehouseId: createSalesOrder ? Number(dispatchWarehouseId) : undefined,
        orderDate: createSalesOrder ? orderDate : undefined,
        expectedDeliveryDate:
          createSalesOrder && expectedDeliveryDate ? expectedDeliveryDate : undefined,
        salesOrderNotes: createSalesOrder ? salesOrderNotes.trim() || undefined : undefined,
        salesOrderItems: createSalesOrder ? parsedSoItems : undefined,
        version: lead.version,
      })

      toast.success(
        updated.convertedSalesOrderNumber
          ? `Converted to ${updated.convertedCustomerCode} & draft ${updated.convertedSalesOrderNumber}`
          : `Converted to customer ${updated.convertedCustomerCode}`
      )
      onConverted(updated)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to convert lead.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[700px] max-h-[90vh] overflow-y-auto">
      <form onSubmit={handleSubmit} className="space-y-5">
        <ModalHeader
          title={`Convert ${lead.leadCode}`}
          subtitle="Promote prospect to Customer and optionally open a Draft Sales Order."
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        {duplicateMatches.length > 0 && mode === 'CREATE_NEW' && (
          <Alert variant="warning">
            <div className="space-y-2">
              <p className="font-medium">Possible matching customer found</p>
              <div className="flex flex-wrap gap-2">
                {duplicateMatches.map((cust) => (
                  <Button
                    key={cust.id}
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMode('LINK_EXISTING')
                      setExistingCustomerId(String(cust.id))
                    }}
                  >
                    Link {cust.customerCode} · {cust.name}
                  </Button>
                ))}
              </div>
            </div>
          </Alert>
        )}

        <div className="flex gap-2">
          <Button
            type="button"
            variant={mode === 'CREATE_NEW' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMode('CREATE_NEW')}
          >
            Create new customer
          </Button>
          <Button
            type="button"
            variant={mode === 'LINK_EXISTING' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMode('LINK_EXISTING')}
          >
            Link existing customer
          </Button>
        </div>

        {mode === 'LINK_EXISTING' ? (
          <Select
            label="Existing customer *"
            searchable
            value={existingCustomerId}
            options={customerOptions}
            onChange={setExistingCustomerId}
            placeholder="Search customer by name, code, or tax ID..."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Customer name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <Input
              label="Contact person"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
            />
            <Input
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="GSTIN / Tax ID"
              value={taxId}
              onChange={(e) => setTaxId(e.target.value)}
              className="sm:col-span-2"
            />
            <Input
              label="Billing address"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
            />
            <Input
              label="Shipping address"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
            />
          </div>
        )}

        <div className="border-t border-hairline pt-4 space-y-3.5">
          <label className="flex items-center gap-2.5 text-sm font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={createSalesOrder}
              onChange={(e) => {
                const checked = e.target.checked
                setCreateSalesOrder(checked)
                if (checked && soRows.length === 0) {
                  setSoRows([
                    { rowId: `so-${Date.now()}`, itemId: '', orderedQuantity: '1', unitPrice: '0' },
                  ])
                }
              }}
              className="h-4 w-4 accent-primary cursor-pointer"
            />
            <span>Also create Draft Sales Order</span>
          </label>

          {createSalesOrder && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Select
                  label="Dispatch warehouse *"
                  value={dispatchWarehouseId}
                  options={warehouseOptions}
                  onChange={setDispatchWarehouseId}
                  placeholder="Select warehouse..."
                />
                <DateField
                  label="Order date *"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                />
                <DateField
                  label="Expected delivery"
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-subtle">Order line items *</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setSoRows((prev) => [
                        ...prev,
                        {
                          rowId: `so-${Date.now()}-${prev.length}`,
                          itemId: '',
                          orderedQuantity: '1',
                          unitPrice: '0',
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add line
                  </Button>
                </div>

                <Table variant="grid">
                  <THead>
                    <tr>
                      <TH className="w-[52%]">Item *</TH>
                      <TH className="w-[20%] text-right">Qty *</TH>
                      <TH className="w-[20%] text-right">Unit price *</TH>
                      <TH className="w-10" />
                    </tr>
                  </THead>
                  <TBody>
                    {soRows.map((row) => (
                      <TR key={row.rowId}>
                        <TD className="p-2">
                          <Select
                            dense
                            searchable
                            value={row.itemId}
                            options={itemOptions}
                            onChange={(val) =>
                              setSoRows((prev) =>
                                prev.map((r) => (r.rowId === row.rowId ? { ...r, itemId: val } : r))
                              )
                            }
                            placeholder={
                              row.labelHint ? `Map "${row.labelHint}" to SKU...` : 'Select SKU...'
                            }
                          />
                        </TD>
                        <TD className="p-2">
                          <Input
                            dense
                            type="number"
                            step="0.001"
                            min="0.001"
                            value={row.orderedQuantity}
                            onChange={(e) =>
                              setSoRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId
                                    ? { ...r, orderedQuantity: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="text-right tabular-nums"
                          />
                        </TD>
                        <TD className="p-2">
                          <Input
                            dense
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.unitPrice}
                            onChange={(e) =>
                              setSoRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, unitPrice: e.target.value } : r
                                )
                              )
                            }
                            className="text-right tabular-nums"
                          />
                        </TD>
                        <TD className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSoRows((prev) => prev.filter((r) => r.rowId !== row.rowId))
                            }
                            aria-label="Remove line"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-destructive-soft hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            </div>
          )}
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Converting...' : 'Convert lead'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

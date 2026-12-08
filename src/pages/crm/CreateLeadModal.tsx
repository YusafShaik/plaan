import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { Table, THead, TBody, TR, TH, TD } from '../../components/ui/Table'
import { crmService } from '../../services/crmService'
import { masterDataService } from '../../services/masterDataService'
import { useAuth } from '../../hooks/useAuth'
import { toast } from '../../lib/feedback'
import type { Item } from '../../types/masterData'
import type { Lead, LeadOwner, LeadSource, SaveLeadPayload } from '../../types/crm'

const LEAD_SOURCE_OPTIONS: { value: LeadSource; label: string }[] = [
  { value: 'INBOUND', label: 'Inbound RFQ' },
  { value: 'WEBSITE', label: 'Website' },
  { value: 'REFERRAL', label: 'Referral' },
  { value: 'TRADE_SHOW', label: 'Trade show' },
  { value: 'OUTBOUND', label: 'Outbound' },
  { value: 'PARTNER', label: 'Partner' },
  { value: 'OTHER', label: 'Other' },
]

interface LeadItemRow {
  rowId: string
  itemId: string
  itemDescription: string
  estimatedQuantity: string
  targetUnitPrice: string
}

export interface CreateLeadModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (lead: Lead) => void
  leadToEdit?: Lead | null
}

export function CreateLeadModal({
  isOpen,
  onClose,
  onSuccess,
  leadToEdit,
}: CreateLeadModalProps) {
  const { user, organization } = useAuth()
  const currency = organization?.baseCurrency || 'INR'
  const isEditing = Boolean(leadToEdit)

  const [owners, setOwners] = useState<LeadOwner[]>([])
  const [items, setItems] = useState<Item[]>([])

  const [leadCode, setLeadCode] = useState('LD-...')
  const [companyName, setCompanyName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [taxId, setTaxId] = useState('')
  const [source, setSource] = useState<string>('INBOUND')
  const [ownerId, setOwnerId] = useState<string>('')
  const [estimatedValue, setEstimatedValue] = useState('')
  const [expectedCloseDate, setExpectedCloseDate] = useState('')
  const [nextFollowUpDate, setNextFollowUpDate] = useState('')
  const [nextActionNote, setNextActionNote] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [shippingAddress, setShippingAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})
  const [leadItems, setLeadItems] = useState<LeadItemRow[]>([])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let active = true

    Promise.all([
      crmService.getOwners(),
      masterDataService.getItems({ active: true, size: 300 }),
    ])
      .then(([ownerList, itemRes]) => {
        if (!active) return
        setOwners(ownerList)
        setItems(itemRes.content)
      })
      .catch(() => {
        if (active) setError('Failed to load owner or catalog item options.')
      })

    Promise.resolve().then(() => {
      if (!active) return
      setError(null)
      if (leadToEdit) {
        setLeadCode(leadToEdit.leadCode)
        setCompanyName(leadToEdit.companyName)
        setContactPerson(leadToEdit.contactPerson || '')
        setPhone(leadToEdit.phone || '')
        setEmail(leadToEdit.email || '')
        setTaxId(leadToEdit.taxId || '')
        setSource(leadToEdit.source || 'INBOUND')
        setOwnerId(String(leadToEdit.ownerId))
        setEstimatedValue(leadToEdit.estimatedValue != null ? String(leadToEdit.estimatedValue) : '')
        setExpectedCloseDate(leadToEdit.expectedCloseDate || '')
        setNextFollowUpDate(leadToEdit.nextFollowUpDate || '')
        setNextActionNote(leadToEdit.nextActionNote || '')
        setBillingAddress(leadToEdit.billingAddress || '')
        setShippingAddress(leadToEdit.shippingAddress || '')
        setNotes(leadToEdit.notes || '')
        setCustomFields(leadToEdit.customFields || {})
        setLeadItems(
          (leadToEdit.items || []).map((li, idx) => ({
            rowId: `li-${li.id || idx}`,
            itemId: li.itemId ? String(li.itemId) : '',
            itemDescription: li.itemDescription || '',
            estimatedQuantity: String(li.estimatedQuantity),
            targetUnitPrice: String(li.targetUnitPrice ?? 0),
          }))
        )
      } else {
        setLeadCode('LD-...')
        setCompanyName('')
        setContactPerson('')
        setPhone('')
        setEmail('')
        setTaxId('')
        setSource('INBOUND')
        setOwnerId(user?.id ? String(user.id) : '')
        setEstimatedValue('')
        setExpectedCloseDate('')
        setNextFollowUpDate(new Date().toISOString().split('T')[0])
        setNextActionNote('')
        setBillingAddress('')
        setShippingAddress('')
        setNotes('')
        setCustomFields({})
        setLeadItems([])

        crmService
          .getNextLeadCode()
          .then((res) => {
            if (active) setLeadCode(res.nextCode)
          })
          .catch(() => {})
      }
    })

    return () => {
      active = false
    }
  }, [isOpen, leadToEdit, user?.id])

  const ownerOptions = useMemo(
    () => owners.map((o) => ({ value: String(o.id), label: o.fullName, meta: o.email })),
    [owners]
  )

  const itemOptions = useMemo(
    () => [
      { value: '', label: 'Custom / unlisted SKU' },
      ...items.map((it) => ({
        value: String(it.id),
        label: `${it.itemCode} · ${it.name}`,
        meta: it.unitOfMeasure,
      })),
    ],
    [items]
  )

  const addItemRow = () => {
    setLeadItems((prev) => [
      ...prev,
      {
        rowId: `li-${Date.now()}-${prev.length}`,
        itemId: '',
        itemDescription: '',
        estimatedQuantity: '1',
        targetUnitPrice: '0',
      },
    ])
  }

  const updateItemRow = (rowId: string, patch: Partial<LeadItemRow>) => {
    setLeadItems((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!companyName.trim()) {
      setError('Company name is required.')
      return
    }
    if (!phone.trim() && !email.trim()) {
      setError('Enter at least a phone number or email address.')
      return
    }

    const parsedItems: NonNullable<SaveLeadPayload['items']> = []
    for (const row of leadItems) {
      const qty = Number(row.estimatedQuantity)
      const price = row.targetUnitPrice === '' ? 0 : Number(row.targetUnitPrice)
      if (!row.itemId && !row.itemDescription.trim()) {
        setError('Each interested item needs a catalog SKU or description.')
        return
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setError('Estimated quantity must be greater than zero.')
        return
      }
      if (!Number.isFinite(price) || price < 0) {
        setError('Target unit price cannot be negative.')
        return
      }
      parsedItems.push({
        itemId: row.itemId ? Number(row.itemId) : undefined,
        itemDescription: row.itemDescription.trim() || undefined,
        estimatedQuantity: qty,
        targetUnitPrice: price,
      })
    }

    const payload: SaveLeadPayload = {
      leadCode: !isEditing && leadCode && leadCode !== 'LD-...' ? leadCode.trim() : undefined,
      companyName: companyName.trim(),
      contactPerson: contactPerson.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      taxId: taxId.trim() || undefined,
      billingAddress: billingAddress.trim() || undefined,
      shippingAddress: shippingAddress.trim() || undefined,
      source: (source as LeadSource) || undefined,
      ownerId: ownerId ? Number(ownerId) : undefined,
      estimatedValue: estimatedValue.trim() ? Number(estimatedValue) : undefined,
      expectedCloseDate: expectedCloseDate || undefined,
      nextFollowUpDate: nextFollowUpDate || undefined,
      nextActionNote: nextActionNote.trim() || undefined,
      notes: notes.trim() || undefined,
      items: parsedItems,
      version: leadToEdit?.version,
      customFields,
    }

    setIsSubmitting(true)
    try {
      const saved = isEditing && leadToEdit
        ? await crmService.updateLead(leadToEdit.id, payload)
        : await crmService.createLead(payload)
      toast.success(isEditing ? `Lead ${saved.leadCode} updated` : `Lead ${saved.leadCode} created`)
      onSuccess(saved)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save lead.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[780px] max-h-[90vh] overflow-y-auto">
      <form onSubmit={handleSubmit} className="space-y-5">
        <ModalHeader
          title={isEditing ? `Edit lead ${leadToEdit?.leadCode}` : 'New lead'}
          subtitle="Capture prospect details, follow-up date, and product interest."
          badge={<Badge variant="neutral" dot={false}>{leadCode}</Badge>}
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Company name *"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="e.g. Deccan Precision Components"
            autoFocus
          />
          <Input
            label="Contact person"
            value={contactPerson}
            onChange={(e) => setContactPerson(e.target.value)}
            placeholder="e.g. Vikram Mehta"
          />
          <Input
            label="Phone *"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98201 44510"
          />
          <Input
            label="Email *"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="buyer@company.com"
          />
          <Select
            label="Source"
            value={source}
            options={LEAD_SOURCE_OPTIONS}
            onChange={setSource}
          />
          <Select
            label="Owner"
            value={ownerId}
            options={ownerOptions}
            onChange={setOwnerId}
            placeholder="Assign owner..."
          />
          <Input
            label={`Estimated value (${currency})`}
            type="number"
            step="0.01"
            min="0"
            value={estimatedValue}
            onChange={(e) => setEstimatedValue(e.target.value)}
            placeholder="0.00"
          />
          <Input
            label="GSTIN / Tax ID"
            value={taxId}
            onChange={(e) => setTaxId(e.target.value)}
            placeholder="Optional tax identifier"
          />
          <DateField
            label="Next follow-up date"
            value={nextFollowUpDate}
            onChange={(e) => setNextFollowUpDate(e.target.value)}
          />
          <DateField
            label="Expected close date"
            value={expectedCloseDate}
            onChange={(e) => setExpectedCloseDate(e.target.value)}
          />
          <Input
            label="Next action note"
            value={nextActionNote}
            onChange={(e) => setNextActionNote(e.target.value)}
            placeholder="e.g. Send revised MOQ quote"
            className="sm:col-span-2"
          />
          <Input
            label="Billing address"
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
            placeholder="Street, city, industrial estate..."
          />
          <Input
            label="Shipping address"
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            placeholder="Delivery site address"
          />
          <Input
            label="Requirement notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Specs, MOQ, payment terms, delivery window..."
            className="sm:col-span-2"
          />
        </div>

        <CustomFieldsSection
          entityType="LEAD"
          values={customFields}
          onChange={setCustomFields}
        />

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-ink">Interested items</p>
              <p className="text-[11px] text-ink-subtle">
                Optional SKU lines prefill draft Sales Orders on conversion.
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={addItemRow}>
              <Plus className="h-3.5 w-3.5" />
              Add item
            </Button>
          </div>

          {leadItems.length > 0 && (
            <Table variant="grid">
              <THead>
                <tr>
                  <TH className="w-[34%]">Catalog SKU</TH>
                  <TH className="w-[30%]">Description</TH>
                  <TH className="w-[14%] text-right">Est. qty</TH>
                  <TH className="w-[16%] text-right">Target price</TH>
                  <TH className="w-10" />
                </tr>
              </THead>
              <TBody>
                {leadItems.map((row) => (
                  <TR key={row.rowId}>
                    <TD className="p-2">
                      <Select
                        dense
                        searchable
                        value={row.itemId}
                        options={itemOptions}
                        onChange={(val) => {
                          const matched = items.find((it) => String(it.id) === val)
                          updateItemRow(row.rowId, {
                            itemId: val,
                            itemDescription: matched ? matched.name : row.itemDescription,
                          })
                        }}
                      />
                    </TD>
                    <TD className="p-2">
                      <Input
                        dense
                        value={row.itemDescription}
                        onChange={(e) =>
                          updateItemRow(row.rowId, { itemDescription: e.target.value })
                        }
                        placeholder="Item or custom spec"
                      />
                    </TD>
                    <TD className="p-2">
                      <Input
                        dense
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={row.estimatedQuantity}
                        onChange={(e) =>
                          updateItemRow(row.rowId, { estimatedQuantity: e.target.value })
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
                        value={row.targetUnitPrice}
                        onChange={(e) =>
                          updateItemRow(row.rowId, { targetUnitPrice: e.target.value })
                        }
                        className="text-right tabular-nums"
                      />
                    </TD>
                    <TD className="p-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setLeadItems((prev) => prev.filter((r) => r.rowId !== row.rowId))
                        }
                        aria-label="Remove row"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle hover:bg-destructive-soft hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create lead'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

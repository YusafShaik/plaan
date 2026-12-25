import { useState, useEffect, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { CustomFieldsSection } from '../../components/ui/CustomFieldsSection'
import { Input, Textarea } from '../../components/ui/Input'
import { FormDisclosure, Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { masterDataService } from '../../services/masterDataService'
import type {
  Customer,
  CreateCustomerPayload,
  UpdateCustomerPayload,
  PriceList,
} from '../../types/masterData'

export interface CreateCustomerModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  customerToEdit?: Customer | null
}

export function CreateCustomerModal({
  isOpen,
  onClose,
  onSuccess,
  customerToEdit,
}: CreateCustomerModalProps) {
  const [showAddresses, setShowAddresses] = useState(false)
  const [showAccountDetails, setShowAccountDetails] = useState(false)
  const [customerCode, setCustomerCode] = useState('CUS-...')
  const [name, setName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [taxId, setTaxId] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [shippingSameAsBilling, setShippingSameAsBilling] = useState(true)
  const [shippingAddress, setShippingAddress] = useState('')
  const [active, setActive] = useState(true)
  const [priceListId, setPriceListId] = useState('')
  const [priceLists, setPriceLists] = useState<PriceList[]>([])
  const [parentCustomerId, setParentCustomerId] = useState('')
  const [territory, setTerritory] = useState('')
  const [parentOptions, setParentOptions] = useState<Customer[]>([])
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({})

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isEditing = Boolean(customerToEdit)

  useEffect(() => {
    if (!isOpen) return

    Promise.resolve().then(() => {
      masterDataService.getActivePriceLists().then(setPriceLists).catch(() => setPriceLists([]))
      masterDataService
        .getCustomers({ active: true, size: 200 })
        .then((page) => setParentOptions(page.content || []))
        .catch(() => setParentOptions([]))

      setShowAddresses(false)
      setShowAccountDetails(false)
      if (customerToEdit) {
        setCustomerCode(customerToEdit.customerCode)
        setName(customerToEdit.name)
        setContactPerson(customerToEdit.contactPerson || '')
        setPhone(customerToEdit.phone || '')
        setEmail(customerToEdit.email || '')
        setTaxId(customerToEdit.taxId || '')
        setBillingAddress(customerToEdit.billingAddress || '')
        const same =
          !customerToEdit.shippingAddress ||
          customerToEdit.shippingAddress === customerToEdit.billingAddress
        setShippingSameAsBilling(same)
        setShippingAddress(customerToEdit.shippingAddress || customerToEdit.billingAddress || '')
        setActive(customerToEdit.active)
        setPriceListId(customerToEdit.priceListId ? String(customerToEdit.priceListId) : '')
        setParentCustomerId(
          customerToEdit.parentCustomerId ? String(customerToEdit.parentCustomerId) : ''
        )
        setTerritory(customerToEdit.territory || '')
        setCustomFields(customerToEdit.customFields || {})
        setError(null)
      } else {
        setName('')
        setContactPerson('')
        setPhone('')
        setEmail('')
        setTaxId('')
        setBillingAddress('')
        setShippingSameAsBilling(true)
        setShippingAddress('')
        setActive(true)
        setPriceListId('')
        setParentCustomerId('')
        setTerritory('')
        setCustomFields({})
        setError(null)

        masterDataService
          .getNextCustomerCode()
          .then((res) => {
            if (res?.nextCode) setCustomerCode(res.nextCode)
          })
          .catch((err) => {
            console.error('Failed to get next customer code', err)
            setCustomerCode('CUS-001')
          })
      }
    })
  }, [isOpen, customerToEdit])

  const handleBillingAddressChange = (val: string) => {
    setBillingAddress(val)
    if (shippingSameAsBilling) {
      setShippingAddress(val)
    }
  }

  const handleToggleShippingSame = (checked: boolean) => {
    setShippingSameAsBilling(checked)
    if (checked) {
      setShippingAddress(billingAddress)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Customer name is required.')
      return
    }

    if (!phone.trim()) {
      setError('Mobile number is required.')
      return
    }

    if (email.trim()) {
      const emailRegex = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
      if (!emailRegex.test(email.trim())) {
        setError('Please enter a valid email address.')
        return
      }
    }

    setIsLoading(true)
    try {
      const finalShippingAddress = shippingSameAsBilling
        ? billingAddress.trim() || undefined
        : shippingAddress.trim() || undefined

      if (isEditing && customerToEdit) {
        const payload: UpdateCustomerPayload = {
          name: name.trim(),
          contactPerson: contactPerson.trim() || undefined,
          phone: phone.trim(),
          email: email.trim() || undefined,
          billingAddress: billingAddress.trim() || undefined,
          shippingAddress: finalShippingAddress,
          taxId: taxId.trim().toUpperCase() || undefined,
          active,
          priceListId: priceListId ? Number(priceListId) : null,
          parentCustomerId: parentCustomerId ? Number(parentCustomerId) : null,
          territory: territory.trim() || null,
          customFields,
        }
        await masterDataService.updateCustomer(customerToEdit.id, payload)
      } else {
        const payload: CreateCustomerPayload = {
          customerCode: customerCode.trim().toUpperCase() || undefined,
          name: name.trim(),
          contactPerson: contactPerson.trim() || undefined,
          phone: phone.trim(),
          email: email.trim() || undefined,
          billingAddress: billingAddress.trim() || undefined,
          shippingAddress: finalShippingAddress,
          taxId: taxId.trim().toUpperCase() || undefined,
          active,
          priceListId: priceListId ? Number(priceListId) : null,
          parentCustomerId: parentCustomerId ? Number(parentCustomerId) : null,
          territory: territory.trim() || null,
          customFields,
        }
        await masterDataService.createCustomer(payload)
      }

      onSuccess?.()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save customer.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} focused busy={isLoading}>
      <div className="space-y-5">
        <ModalHeader title={isEditing ? 'Edit customer' : 'Add customer'} />
        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
          <Input
            label="Customer name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isLoading}
            required
          />

          <Input
            label="Email (optional)"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
          />

          <Input
            label="Mobile number"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={isLoading}
          />

          <div className="space-y-2">
            <FormDisclosure label="Addresses" open={showAddresses} onToggle={() => setShowAddresses((open) => !open)}>
              <Textarea
                label="Billing address"
                rows={2}
                value={billingAddress}
                onChange={(e) => handleBillingAddressChange(e.target.value)}
                disabled={isLoading}
              />

              <Checkbox
                label="Shipping address matches billing address"
                checked={shippingSameAsBilling}
                onChange={(e) => handleToggleShippingSame(e.target.checked)}
                disabled={isLoading}
              />

              {!shippingSameAsBilling && (
                <Textarea
                  label="Shipping address"
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  disabled={isLoading}
                />
              )}
            </FormDisclosure>
            <FormDisclosure
              label="Account and tax settings"
              summary={customerCode}
              open={showAccountDetails}
              onToggle={() => setShowAccountDetails((open) => !open)}
            >
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input
                  label="Customer code"
                  value={customerCode}
                  onChange={(e) => setCustomerCode(e.target.value.toUpperCase())}
                  disabled={isEditing || isLoading}
                  className="[&_input]:tabular-nums"
                  rightElement={
                    !isEditing ? (
                      <span className="text-[11.5px] text-ink-tertiary">Auto</span>
                    ) : undefined
                  }
                />
                <Input
                  label="Contact person"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  disabled={isLoading}
                />
                <Input
                  label="GSTIN / Tax ID"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                  disabled={isLoading}
                  className="[&_input]:tabular-nums"
                />
                <Select
                  label="Parent dealer"
                  searchable
                  value={parentCustomerId}
                  onChange={setParentCustomerId}
                  disabled={isLoading}
                  placeholder="None"
                  options={[
                    { value: '', label: 'None' },
                    ...parentOptions
                      .filter((c) => !customerToEdit || c.id !== customerToEdit.id)
                      .map((c) => ({
                        value: String(c.id),
                        label: c.name,
                        meta: c.customerCode,
                      })),
                  ]}
                />
                <Input
                  label="Territory"
                  value={territory}
                  onChange={(e) => setTerritory(e.target.value)}
                  disabled={isLoading}
                />
                <Select
                  label="Price list"
                  value={priceListId}
                  onChange={setPriceListId}
                  disabled={isLoading}
                  placeholder="Manual pricing"
                  options={[
                    { value: '', label: 'Manual pricing' },
                    ...priceLists.map((pl) => ({
                      value: String(pl.id),
                      label: pl.name,
                      meta: pl.code,
                    })),
                  ]}
                />
                <Select
                  label="Status"
                  value={active ? 'active' : 'inactive'}
                  onChange={(v) => setActive(v === 'active')}
                  disabled={isLoading}
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Inactive' },
                  ]}
                />
              </div>
            </FormDisclosure>
          </div>

          <CustomFieldsSection
            entityType="CUSTOMER"
            values={customFields}
            onChange={setCustomFields}
          />

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>Go back</Button>
            <Button type="submit" variant="primary" disabled={!name.trim() || !phone.trim()} isLoading={isLoading}>
              {isEditing ? 'Save changes' : 'Create customer'}
            </Button>
          </ModalFooter>
        </form>
      </div>
    </Modal>
  )
}

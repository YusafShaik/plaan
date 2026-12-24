import { useState, useEffect, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { masterDataService } from '../../services/masterDataService'
import type { CreateSupplierPayload, Supplier } from '../../types/masterData'

export interface CreateSupplierModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (payload: CreateSupplierPayload) => Promise<void>
  supplierToEdit?: Supplier | null
}

export function CreateSupplierModal({
  isOpen,
  onClose,
  onSubmit,
  supplierToEdit = null,
}: CreateSupplierModalProps) {
  const isEdit = supplierToEdit !== null
  const [supplierCode, setSupplierCode] = useState('SUP-...')
  const [name, setName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [taxId, setTaxId] = useState('')
  const [active, setActive] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    Promise.resolve().then(() => {
      if (!isMounted) return
      setError(null)
      setSupplierCode(supplierToEdit?.supplierCode ?? 'SUP-...')
      setName(supplierToEdit?.name ?? '')
      setContactPerson(supplierToEdit?.contactPerson ?? '')
      setPhone(supplierToEdit?.phone ?? '')
      setEmail(supplierToEdit?.email ?? '')
      setAddress(supplierToEdit?.address ?? '')
      setTaxId(supplierToEdit?.taxId ?? '')
      setActive(supplierToEdit?.active ?? true)
    })
    if (!supplierToEdit) {
      masterDataService
        .getNextSupplierCode()
        .then((res) => {
          if (isMounted && res?.nextCode) {
            setSupplierCode(res.nextCode)
          }
        })
        .catch((err) => {
          console.error('Failed to get next supplier code', err)
        })
    }
    return () => {
      isMounted = false
    }
  }, [isOpen, supplierToEdit])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Supplier name is required.')
      return
    }

    setIsLoading(true)
    try {
      const payload: CreateSupplierPayload = {
        supplierCode: supplierCode.trim().toUpperCase(),
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim().toUpperCase() || undefined,
        active,
      }

      await onSubmit(payload)
      onClose()
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : isEdit ? 'Failed to update supplier.' : 'Failed to create supplier.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[580px] p-6 sm:p-7">
      <div className="space-y-4">
        <ModalHeader
          title={isEdit ? 'Edit supplier' : 'Add supplier'}
          subtitle={
            isEdit
              ? 'Update contact, tax, and status details for this supplier.'
              : 'Register a vendor or procurement supplier in your directory.'
          }
          onClose={onClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_168px] gap-3.5">
            <Input
              label="Supplier name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading}
              autoFocus
            />

            <Input
              label="Supplier code"
              value={supplierCode}
              onChange={(e) => setSupplierCode(e.target.value.toUpperCase())}
              disabled={isLoading || isEdit}
              className="[&_input]:tabular-nums"
              rightElement={
                isEdit ? undefined : <span className="text-[11.5px] text-ink-tertiary">Auto</span>
              }
            />
          </div>

          <div className="border-t border-hairline/70 pt-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Contact person"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                disabled={isLoading}
              />
              <Input
                label="Phone number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isLoading}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
              />
              <Input
                label="GSTIN / Tax ID"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                disabled={isLoading}
                className="[&_input]:tabular-nums"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_148px] gap-3.5">
              <Input
                label="Business address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={isLoading}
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
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEdit ? 'Save changes' : 'Save supplier'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}

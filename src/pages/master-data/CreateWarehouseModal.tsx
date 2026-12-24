import { useState, useEffect, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { masterDataService } from '../../services/masterDataService'
import type { CreateWarehousePayload, Warehouse } from '../../types/masterData'

export interface CreateWarehouseModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (payload: CreateWarehousePayload) => Promise<void>
  warehouseToEdit?: Warehouse | null
}

export function CreateWarehouseModal({
  isOpen,
  onClose,
  onSubmit,
  warehouseToEdit = null,
}: CreateWarehouseModalProps) {
  const isEdit = warehouseToEdit !== null
  const [warehouseCode, setWarehouseCode] = useState('WH-...')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [description, setDescription] = useState('')
  const [active, setActive] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let isMounted = true
    Promise.resolve().then(() => {
      if (!isMounted) return
      setError(null)
      setWarehouseCode(warehouseToEdit?.warehouseCode ?? 'WH-...')
      setName(warehouseToEdit?.name ?? '')
      setAddress(warehouseToEdit?.address ?? '')
      setDescription(warehouseToEdit?.description ?? '')
      setActive(warehouseToEdit?.active ?? true)
    })
    if (!warehouseToEdit) {
      masterDataService
        .getNextWarehouseCode()
        .then((res) => {
          if (isMounted && res?.nextCode) {
            setWarehouseCode(res.nextCode)
          }
        })
        .catch((err) => {
          console.error('Failed to get next warehouse code', err)
        })
    }
    return () => {
      isMounted = false
    }
  }, [isOpen, warehouseToEdit])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim()) {
      setError('Warehouse name is required.')
      return
    }

    setIsLoading(true)
    try {
      const payload: CreateWarehousePayload = {
        warehouseCode: warehouseCode.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim() || undefined,
        description: description.trim() || undefined,
        active,
      }

      await onSubmit(payload)
      onClose()
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : isEdit ? 'Failed to update warehouse.' : 'Failed to create warehouse.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[540px] p-6 sm:p-7">
      <div className="space-y-4">
        <ModalHeader
          title={isEdit ? 'Edit warehouse' : 'Add warehouse'}
          subtitle={
            isEdit
              ? 'Update location, description, and status details for this warehouse.'
              : 'Register a storage facility or depot in your directory.'
          }
          onClose={onClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-3.5">
            <Input
              label="Warehouse name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading}
              autoFocus
            />

            <Input
              label="Warehouse code"
              value={warehouseCode}
              onChange={(e) => setWarehouseCode(e.target.value.toUpperCase())}
              disabled={isLoading || isEdit}
              className="[&_input]:tabular-nums"
              rightElement={
                isEdit ? undefined : <span className="text-[11.5px] text-ink-tertiary">Auto</span>
              }
            />
          </div>

          <Input
            label="Address / location"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={isLoading}
          />

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_148px] gap-3.5">
            <Input
              label="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEdit ? 'Save changes' : 'Save warehouse'}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}

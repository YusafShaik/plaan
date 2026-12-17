import { useState, useEffect, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal, ModalHeader } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { masterDataService } from '../../services/masterDataService'
import type { CreateWarehousePayload } from '../../types/masterData'

export interface CreateWarehouseModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (payload: CreateWarehousePayload) => Promise<void>
}

export function CreateWarehouseModal({
  isOpen,
  onClose,
  onSubmit,
}: CreateWarehouseModalProps) {
  const [warehouseCode, setWarehouseCode] = useState('WH-...')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [description, setDescription] = useState('')
  const [active, setActive] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    if (isOpen) {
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
  }, [isOpen])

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

      setName('')
      setAddress('')
      setDescription('')
      setActive(true)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create warehouse.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[540px] p-6 sm:p-7">
      <div className="space-y-4">
        <ModalHeader
          title="Add warehouse"
          subtitle="Register a storage facility or depot in your directory."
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
              disabled={isLoading}
              className="[&_input]:tabular-nums"
              rightElement={<span className="text-[11.5px] text-ink-tertiary">Auto</span>}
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
              Save warehouse
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  )
}

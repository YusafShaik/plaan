import { useEffect, useState, type FormEvent } from 'react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Checkbox } from '../../components/ui/Checkbox'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  CreateEquipmentPayload,
  Equipment,
  EquipmentOperationalStatus,
  EquipmentRecordStatus,
  UpdateEquipmentPayload,
} from '../../types/maintenance'

export interface CreateEquipmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (created?: Equipment) => void
  equipmentToEdit?: Equipment | null
}

const OPERATIONAL_OPTIONS = [
  { value: 'OPERATIONAL', label: 'Operational' },
  { value: 'UNDER_MAINTENANCE', label: 'Under Maintenance' },
  { value: 'BREAKDOWN', label: 'Breakdown' },
]

export function CreateEquipmentModal({
  isOpen,
  onClose,
  onSuccess,
  equipmentToEdit,
}: CreateEquipmentModalProps) {
  const isEditing = Boolean(equipmentToEdit)

  const [equipmentCode, setEquipmentCode] = useState('EQ-...')
  const [equipmentName, setEquipmentName] = useState('')
  const [manufacturer, setManufacturer] = useState('')
  const [modelNumber, setModelNumber] = useState('')
  const [serialNumber, setSerialNumber] = useState('')
  const [location, setLocation] = useState('')
  const [installationDate, setInstallationDate] = useState('')
  const [description, setDescription] = useState('')
  const [operationalStatus, setOperationalStatus] =
    useState<EquipmentOperationalStatus>('OPERATIONAL')
  const [recordStatus, setRecordStatus] = useState<EquipmentRecordStatus>('ACTIVE')
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    if (!isOpen) return

    const timer = window.setTimeout(() => {
      setError(null)

      if (equipmentToEdit) {
        setEquipmentCode(equipmentToEdit.equipmentCode)
        setEquipmentName(equipmentToEdit.equipmentName)
        setManufacturer(equipmentToEdit.manufacturer || '')
        setModelNumber(equipmentToEdit.modelNumber || '')
        setSerialNumber(equipmentToEdit.serialNumber || '')
        setLocation(equipmentToEdit.location || '')
        setInstallationDate(equipmentToEdit.installationDate || '')
        setDescription(equipmentToEdit.description || '')
        setOperationalStatus(equipmentToEdit.operationalStatus)
        setRecordStatus(equipmentToEdit.recordStatus)
        setIsLoading(false)
        return
      }

      setEquipmentName('')
      setManufacturer('')
      setModelNumber('')
      setSerialNumber('')
      setLocation('')
      setInstallationDate('')
      setDescription('')
      setOperationalStatus('OPERATIONAL')
      setRecordStatus('ACTIVE')
      setIsLoading(true)

      maintenanceService
        .getNextEquipmentCode()
        .then((res) => {
          if (mounted) setEquipmentCode(res.nextCode)
        })
        .catch((err: unknown) => {
          if (mounted) setError(err instanceof Error ? err.message : 'Failed to load next code')
        })
        .finally(() => {
          if (mounted) setIsLoading(false)
        })
    }, 0)

    return () => {
      mounted = false
      window.clearTimeout(timer)
    }
  }, [isOpen, equipmentToEdit])

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!equipmentName.trim()) {
      setError('Equipment name is required.')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      if (isEditing && equipmentToEdit) {
        const payload: UpdateEquipmentPayload = {
          equipmentName: equipmentName.trim(),
          manufacturer: manufacturer.trim() || null,
          modelNumber: modelNumber.trim() || null,
          serialNumber: serialNumber.trim() || null,
          location: location.trim() || null,
          installationDate: installationDate || null,
          description: description.trim() || null,
          operationalStatus,
          recordStatus,
        }
        await maintenanceService.updateEquipment(equipmentToEdit.id, payload)
      } else {
        const payload: CreateEquipmentPayload = {
          equipmentCode: equipmentCode.trim() || undefined,
          equipmentName: equipmentName.trim(),
          manufacturer: manufacturer.trim() || undefined,
          modelNumber: modelNumber.trim() || undefined,
          serialNumber: serialNumber.trim() || undefined,
          location: location.trim() || undefined,
          installationDate: installationDate || null,
          description: description.trim() || undefined,
          operationalStatus,
          recordStatus,
        }
        const created = await maintenanceService.createEquipment(payload)
        onSuccess(created)
        onClose()
        return
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save equipment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="!max-w-[640px] max-h-[92vh] overflow-y-auto p-5 sm:p-7"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ModalHeader
          title={isEditing ? 'Edit equipment' : 'Register equipment'}
          subtitle={`Maintenance · Equipment · ${isEditing ? equipmentCode : 'New'}`}
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Equipment Code *"
            value={equipmentCode}
            onChange={(e) => setEquipmentCode(e.target.value)}
            disabled={isLoading || isSubmitting || isEditing}
          />
          <Input
            label="Equipment Name *"
            value={equipmentName}
            onChange={(e) => setEquipmentName(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <Input
            label="Manufacturer"
            value={manufacturer}
            onChange={(e) => setManufacturer(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <Input
            label="Model Number"
            value={modelNumber}
            onChange={(e) => setModelNumber(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <Input
            label="Serial Number"
            value={serialNumber}
            onChange={(e) => setSerialNumber(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <Input
            label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <DateField
            label="Installation Date"
            value={installationDate}
            onChange={(e) => setInstallationDate(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <Select
            label="Operational Status"
            value={operationalStatus}
            onChange={(v) => setOperationalStatus(v as EquipmentOperationalStatus)}
            options={OPERATIONAL_OPTIONS}
            disabled={isLoading || isSubmitting}
          />
        </div>

        <Textarea
          label="Description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isLoading || isSubmitting}
        />

        <Checkbox
          label="Active"
          checked={recordStatus === 'ACTIVE'}
          onChange={(e) => setRecordStatus(e.target.checked ? 'ACTIVE' : 'INACTIVE')}
          disabled={isLoading || isSubmitting}
        />

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isLoading || isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Equipment'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

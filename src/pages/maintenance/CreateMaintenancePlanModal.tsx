import { useEffect, useState, type FormEvent } from 'react'
import { Modal, ModalHeader, ModalFooter } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { DateField } from '../../components/ui/DateField'
import { Alert } from '../../components/ui/Alert'
import { Checkbox } from '../../components/ui/Checkbox'
import { CreateEquipmentModal } from './CreateEquipmentModal'
import { maintenanceService } from '../../services/maintenanceService'
import type {
  CreateMaintenancePlanPayload,
  Equipment,
  MaintenancePlan,
  MaintenancePlanStatus,
  UpdateMaintenancePlanPayload,
} from '../../types/maintenance'

export interface CreateMaintenancePlanModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  planToEdit?: MaintenancePlan | null
  defaultEquipmentId?: number | null
}

function addDaysToToday(daysStr: string): string {
  const days = Number(daysStr)
  if (!Number.isInteger(days) || days <= 0) return ''
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function CreateMaintenancePlanModal({
  isOpen,
  onClose,
  onSuccess,
  planToEdit,
  defaultEquipmentId,
}: CreateMaintenancePlanModalProps) {
  const isEditing = Boolean(planToEdit)

  const [planNumber, setPlanNumber] = useState('MP-...')
  const [planName, setPlanName] = useState('')
  const [equipmentId, setEquipmentId] = useState<number | ''>('')
  const [frequencyDays, setFrequencyDays] = useState('30')
  const [firstDueDate, setFirstDueDate] = useState('')
  const [instructions, setInstructions] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<MaintenancePlanStatus>('ACTIVE')
  const [equipmentOptions, setEquipmentOptions] = useState<Equipment[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCreateEquipmentOpen, setIsCreateEquipmentOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    if (!isOpen) return

    const timer = window.setTimeout(() => {
      setError(null)
      setIsLoading(true)

      const loadEquipment = maintenanceService.getEquipment({
        recordStatus: 'ACTIVE',
        size: 200,
      })

      if (planToEdit) {
        setPlanNumber(planToEdit.planNumber)
        setPlanName(planToEdit.planName)
        setEquipmentId(planToEdit.equipmentId)
        setFrequencyDays(String(planToEdit.frequencyDays))
        setFirstDueDate(planToEdit.firstDueDate)
        setInstructions(planToEdit.instructions)
        setNotes(planToEdit.notes || '')
        setStatus(planToEdit.status)

        Promise.all([
          loadEquipment,
          maintenanceService.getEquipmentById(planToEdit.equipmentId).catch(() => null),
        ])
          .then(([activePage, current]) => {
            if (!mounted) return
            const map = new Map<number, Equipment>()
            activePage.content.forEach((e) => map.set(e.id, e))
            if (current) map.set(current.id, current)
            setEquipmentOptions(Array.from(map.values()))
          })
          .catch((err: unknown) => {
            if (mounted) setError(err instanceof Error ? err.message : 'Failed to load equipment')
          })
          .finally(() => {
            if (mounted) setIsLoading(false)
          })
        return
      }

      setPlanName('')
      setFrequencyDays('30')
      setFirstDueDate(addDaysToToday('30'))
      setInstructions('')
      setNotes('')
      setStatus('ACTIVE')
      setEquipmentId(defaultEquipmentId ?? '')

      Promise.all([loadEquipment, maintenanceService.getNextPlanNumber()])
        .then(([equipPage, next]) => {
          if (!mounted) return
          setEquipmentOptions(equipPage.content)
          setPlanNumber(next.nextCode)
          if (defaultEquipmentId) setEquipmentId(defaultEquipmentId)
        })
        .catch((err: unknown) => {
          if (mounted) setError(err instanceof Error ? err.message : 'Failed to load form data')
        })
        .finally(() => {
          if (mounted) setIsLoading(false)
        })
    }, 0)

    return () => {
      mounted = false
      window.clearTimeout(timer)
    }
  }, [isOpen, planToEdit, defaultEquipmentId])

  const handleFrequencyChange = (val: string) => {
    setFrequencyDays(val)
    if (!isEditing) {
      const nextDate = addDaysToToday(val)
      if (nextDate) setFirstDueDate(nextDate)
    }
  }

  const handleEquipmentCreated = (created?: Equipment) => {
    if (!created) return
    setEquipmentOptions((prev) => [...prev.filter((e) => e.id !== created.id), created])
    setEquipmentId(created.id)
  }

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!planName.trim()) {
      setError('Plan name is required.')
      return
    }
    if (equipmentId === '') {
      setError('Equipment is required.')
      return
    }
    const freq = Number(frequencyDays)
    if (!Number.isInteger(freq) || freq <= 0) {
      setError('Frequency must be a whole number greater than zero.')
      return
    }
    if (!firstDueDate) {
      setError('First due date is required.')
      return
    }
    if (!instructions.trim()) {
      setError('Maintenance instructions are required.')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      if (isEditing && planToEdit) {
        const payload: UpdateMaintenancePlanPayload = {
          planName: planName.trim(),
          equipmentId: Number(equipmentId),
          frequencyDays: freq,
          firstDueDate,
          instructions: instructions.trim(),
          notes: notes.trim() || null,
          status,
        }
        await maintenanceService.updateMaintenancePlan(planToEdit.id, payload)
      } else {
        const payload: CreateMaintenancePlanPayload = {
          planNumber: planNumber.trim() || undefined,
          planName: planName.trim(),
          equipmentId: Number(equipmentId),
          frequencyDays: freq,
          firstDueDate,
          instructions: instructions.trim(),
          notes: notes.trim() || undefined,
          status,
        }
        await maintenanceService.createMaintenancePlan(payload)
      }
      onSuccess()
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save maintenance plan.')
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
          title={isEditing ? 'Edit maintenance plan' : 'Create maintenance plan'}
          subtitle={`Maintenance · Maintenance plans · ${isEditing ? planNumber : 'New'}`}
          onClose={onClose}
          disabled={isSubmitting}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Plan Number" value={planNumber} disabled />
          <Input
            label="Plan Name *"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Select
              label="Equipment *"
              value={equipmentId === '' ? '' : equipmentId}
              onChange={(v) => setEquipmentId(v ? Number(v) : '')}
              disabled={isLoading || isSubmitting}
              placeholder="Select equipment..."
              options={equipmentOptions.map((e) => ({
                value: e.id,
                label: `${e.equipmentCode} — ${e.equipmentName}`,
              }))}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsCreateEquipmentOpen(true)}
            disabled={isLoading || isSubmitting}
          >
            + Create equipment
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Frequency (Days) *"
            type="number"
            min={1}
            step={1}
            value={frequencyDays}
            onChange={(e) => handleFrequencyChange(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
          <DateField
            label="First Due Date *"
            value={firstDueDate}
            onChange={(e) => setFirstDueDate(e.target.value)}
            disabled={isLoading || isSubmitting}
          />
        </div>

        <Textarea
          label="Maintenance instructions *"
          rows={4}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          disabled={isLoading || isSubmitting}
        />

        <Textarea
          label="Notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={isLoading || isSubmitting}
        />

        <Checkbox
          label="Active"
          checked={status === 'ACTIVE'}
          onChange={(e) => setStatus(e.target.checked ? 'ACTIVE' : 'INACTIVE')}
          disabled={isLoading || isSubmitting}
        />

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isLoading || isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Plan'}
          </Button>
        </ModalFooter>
      </form>

      <CreateEquipmentModal
        isOpen={isCreateEquipmentOpen}
        onClose={() => setIsCreateEquipmentOpen(false)}
        onSuccess={handleEquipmentCreated}
      />
    </Modal>
  )
}

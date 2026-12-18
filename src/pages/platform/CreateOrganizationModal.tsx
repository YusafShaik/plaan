import { useEffect, useState, type FormEvent } from 'react'
import { Modal, ModalFooter, ModalHeader } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { Checkbox } from '../../components/ui/Checkbox'
import { IndustryPackPicker } from './IndustryPackPicker'
import { orgConfigService } from '../../services/orgConfigService'
import type { IndustryPackSummary } from '../../types/config'
import type { CreateOrganizationPayload } from '../../types/platform'

export interface CreateOrganizationModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (payload: CreateOrganizationPayload) => Promise<void>
}

const COUNTRIES = [
  'India',
  'United States',
  'Germany',
  'United Kingdom',
  'Japan',
  'Singapore',
  'United Arab Emirates',
  'Canada',
  'Australia',
]

const CURRENCIES = [
  'INR — Indian Rupee',
  'USD — US Dollar',
  'EUR — Euro',
  'GBP — British Pound',
  'JPY — Japanese Yen',
  'AED — UAE Dirham',
  'SGD — Singapore Dollar',
]

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Tokyo',
  'Asia/Singapore',
]

export function CreateOrganizationModal({
  isOpen,
  onClose,
  onSubmit,
}: CreateOrganizationModalProps) {
  const [name, setName] = useState('')
  const [country, setCountry] = useState('India')
  const [baseCurrency, setBaseCurrency] = useState('INR — Indian Rupee')
  const [timeZone, setTimeZone] = useState('Asia/Kolkata')
  const [adminFullName, setAdminFullName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [flowPreset, setFlowPreset] = useState('FULL_MANUFACTURING')
  const [industryPack, setIndustryPack] = useState('')
  const [packs, setPacks] = useState<IndustryPackSummary[]>([])
  const [allowOrgAdminCustomization, setAllowOrgAdminCustomization] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || packs.length > 0) return
    orgConfigService
      .listIndustryPacks()
      .then(setPacks)
      .catch(() => {})
  }, [isOpen, packs.length])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!name.trim() || !adminFullName.trim() || !adminEmail.trim()) {
      setError('Please fill in all mandatory fields.')
      return
    }

    setIsLoading(true)
    try {
      await onSubmit({
        organizationName: name.trim(),
        country,
        baseCurrency,
        timeZone,
        adminFullName: adminFullName.trim(),
        adminEmail: adminEmail.trim(),
        flowPreset,
        allowOrgAdminCustomization,
        industryPack: industryPack || undefined,
      })
      // Reset form on success
      setName('')
      setAdminFullName('')
      setAdminEmail('')
      setIndustryPack('')
      onClose()
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message)
      } else {
        setError('Failed to create organization. Please verify your input.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[660px] max-h-[90vh] overflow-y-auto">
      <form onSubmit={handleSubmit} className="space-y-4">
        <ModalHeader
          title="Create Organization"
          subtitle="Set up a new customer workspace and its administrator."
          onClose={onClose}
          disabled={isLoading}
        />

        {error && <Alert variant="destructive">{error}</Alert>}

        <Input
          id="orgName"
          label="Organization name *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={isLoading}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Country"
            value={country}
            options={COUNTRIES.map((c) => ({ value: c, label: c }))}
            onChange={setCountry}
            disabled={isLoading}
          />
          <Select
            label="Base currency"
            value={baseCurrency}
            options={CURRENCIES.map((cur) => ({ value: cur, label: cur }))}
            onChange={setBaseCurrency}
            disabled={isLoading}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Time zone"
            value={timeZone}
            options={TIMEZONES.map((tz) => ({ value: tz, label: tz }))}
            onChange={setTimeZone}
            disabled={isLoading}
          />
          <Select
            label="Starter module bundle"
            value={flowPreset}
            options={[
              { value: 'FULL_MANUFACTURING', label: 'Full Operations (All Modules)' },
              { value: 'AGRI_DISTRIBUTOR', label: 'Commercial & Distribution' },
              { value: 'RETAIL_GROCERY', label: 'Lean Stock, Sales & Finance' },
            ]}
            onChange={setFlowPreset}
            disabled={isLoading || Boolean(industryPack)}
          />
        </div>

        {packs.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <label className="block text-[12px] font-medium text-ink">
              Industry pack starter (optional — seeds custom fields, KPIs &amp; QC rules)
            </label>
            <IndustryPackPicker
              packs={packs}
              value={industryPack}
              onChange={setIndustryPack}
              allowNone
              disabled={isLoading}
            />
          </div>
        )}

        <div className="border-t border-hairline pt-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Organization administrator
            </h3>
            <p className="text-xs text-ink-subtle mt-0.5">
              Initial administrator account details.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              id="adminName"
              label="Full name *"
              value={adminFullName}
              onChange={(e) => setAdminFullName(e.target.value)}
              disabled={isLoading}
            />
            <Input
              id="adminEmail"
              label="Work email *"
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              disabled={isLoading}
            />
          </div>
          <p className="text-xs text-ink-subtle">
            Initial password will be set to <code className="tabular-nums text-ink">12345678</code>.
          </p>
        </div>

        <div className="pt-1">
          <Checkbox
            label="Allow Org Admin to customize flows, approvals, fields & metrics"
            checked={allowOrgAdminCustomization}
            onChange={(e) => setAllowOrgAdminCustomization(e.target.checked)}
            disabled={isLoading}
          />
        </div>

        <ModalFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isLoading}
          >
            Create Organization
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

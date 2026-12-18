import { useEffect, useState } from 'react'
import { Download, Save } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Alert } from '../../components/ui/Alert'
import { financeService } from '../../services/financeService'
import { toast } from '../../lib/feedback'

function currentYearMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function downloadJsonFile(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function GstReturnsPage() {
  const [month, setMonth] = useState(currentYearMonth)
  const [exporting, setExporting] = useState<'gstr1' | 'gstr3b' | null>(null)
  const [savingConfig, setSavingConfig] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [provider, setProvider] = useState('SANDBOX')
  const [environment, setEnvironment] = useState('SANDBOX')
  const [gstin, setGstin] = useState('')
  const [apiBaseUrl, setApiBaseUrl] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [hasClientSecret, setHasClientSecret] = useState(false)

  useEffect(() => {
    financeService
      .getGspConfig()
      .then((cfg) => {
        setProvider(cfg.provider || 'SANDBOX')
        setEnvironment(cfg.environment || 'SANDBOX')
        setGstin(cfg.gstin || '')
        setApiBaseUrl(cfg.apiBaseUrl || '')
        setClientId(cfg.clientId || '')
        setHasClientSecret(Boolean(cfg.hasClientSecret))
      })
      .catch(() => {})
  }, [])

  const handleExport = async (type: 'gstr1' | 'gstr3b') => {
    setExporting(type)
    setError(null)
    try {
      const data =
        type === 'gstr1'
          ? await financeService.exportGstr1(month)
          : await financeService.exportGstr3b(month)
      downloadJsonFile(data, `${type}-${month}.json`)
      toast.success(`Exported ${type.toUpperCase()} for ${month}`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Failed to export ${type.toUpperCase()}`)
    } finally {
      setExporting(null)
    }
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingConfig(true)
    setError(null)
    try {
      const saved = await financeService.saveGspConfig({
        provider,
        environment,
        gstin: gstin.trim() || undefined,
        apiBaseUrl: apiBaseUrl.trim() || undefined,
        clientId: clientId.trim() || undefined,
        clientSecret: clientSecret.trim() || undefined,
      })
      setHasClientSecret(saved.hasClientSecret)
      setClientSecret('')
      toast.success('GSP configuration saved')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save GSP configuration')
    } finally {
      setSavingConfig(false)
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-medium text-ink">GST Returns Export</h2>
            <p className="text-[13px] text-ink-subtle">
              Download GSTN-schema JSON files for GSTR-1 (B2B, CDNR, HSN) and GSTR-3B from posted invoices.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-40"
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={exporting !== null}
              onClick={() => void handleExport('gstr1')}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'gstr1' ? 'Exporting...' : 'GSTR-1 JSON'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={exporting !== null}
              onClick={() => void handleExport('gstr3b')}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'gstr3b' ? 'Exporting...' : 'GSTR-3B JSON'}
            </Button>
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSaveConfig(e)}
        className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-medium text-ink">NIC e-Invoice & e-Way Bill GSP Configuration</h2>
            <p className="text-[13px] text-ink-subtle">
              Configure Sandbox or live ClearTax / MasterGST credentials for IRN and e-Way Bill generation.
            </p>
          </div>
          <Badge variant={environment === 'PRODUCTION' ? 'success' : 'neutral'} size="sm">
            {provider} · {environment}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">GSP Provider</label>
            <Select
              value={provider}
              onChange={(val) => setProvider(val)}
              options={[
                { value: 'SANDBOX', label: 'Built-in NIC Sandbox' },
                { value: 'CLEARTAX', label: 'ClearTax GSP' },
                { value: 'MASTERGST', label: 'MasterGST GSP' },
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">Environment</label>
            <Select
              value={environment}
              onChange={(val) => setEnvironment(val)}
              options={[
                { value: 'SANDBOX', label: 'Sandbox' },
                { value: 'PRODUCTION', label: 'Production' },
              ]}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">Seller GSTIN</label>
            <Input
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="27AABCU9603R1ZM"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">API Base URL</label>
            <Input
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              placeholder="https://api.cleartax.in/..."
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">Client ID</label>
            <Input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="GSP Client ID"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-ink-subtle">
              Client Secret {hasClientSecret ? '(saved)' : ''}
            </label>
            <Input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={hasClientSecret ? '•••••••• (leave blank to keep)' : 'GSP Client Secret'}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" disabled={savingConfig}>
            <Save className="h-3.5 w-3.5" />
            {savingConfig ? 'Saving...' : 'Save GSP config'}
          </Button>
        </div>
      </form>
    </div>
  )
}

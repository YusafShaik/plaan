import { useEffect, useState } from 'react'
import { Download, FileJson, Save, ShieldCheck } from 'lucide-react'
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

const PROVIDER_LABELS: Record<string, string> = {
  SANDBOX: 'Built-in NIC Sandbox',
  CLEARTAX: 'ClearTax',
  MASTERGST: 'MasterGST',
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

  const envLabel = environment === 'PRODUCTION' ? 'Production' : 'Sandbox'
  const statusLabel =
    provider === 'SANDBOX' && environment === 'SANDBOX'
      ? 'Sandbox'
      : `${PROVIDER_LABELS[provider] || provider} · ${envLabel}`

  return (
    <div className="space-y-6">
      {error && <Alert variant="destructive">{error}</Alert>}

      {/* Return exports — matches Mercury Integrations surface & row list (Mobbin 0bba63f7 / cb40503d) */}
      <section className="rounded-xl border border-hairline bg-surface-1 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-hairline/60">
          <div className="space-y-1">
            <h2 className="text-[15px] font-medium text-ink">Return exports</h2>
            <p className="text-[13px] text-ink-subtle">
              Download GSTN-schema JSON files generated from your posted invoices.
            </p>
          </div>
          <div className="w-[172px] shrink-0">
            <Input
              dense
              type="month"
              aria-label="Filing period"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>
        </div>

        <div className="divide-y divide-hairline/60">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                <FileJson className="h-4 w-4 stroke-[1.7]" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-ink">GSTR-1</p>
                <p className="text-[12.5px] text-ink-subtle truncate">
                  Outward supplies — B2B invoices, CDNR credit/debit notes &amp; HSN summary
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="whitespace-nowrap shrink-0"
              disabled={exporting !== null}
              onClick={() => void handleExport('gstr1')}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'gstr1' ? 'Exporting...' : 'Export JSON'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-subtle">
                <FileJson className="h-4 w-4 stroke-[1.7]" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-ink">GSTR-3B</p>
                <p className="text-[12.5px] text-ink-subtle truncate">
                  Monthly self-assessed summary return &amp; net GST liability
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="whitespace-nowrap shrink-0"
              disabled={exporting !== null}
              onClick={() => void handleExport('gstr3b')}
            >
              <Download className="h-3.5 w-3.5 text-ink-subtle" />
              {exporting === 'gstr3b' ? 'Exporting...' : 'Export JSON'}
            </Button>
          </div>
        </div>
      </section>

      {/* GSP configuration card — breathable 2-col Mercury settings form */}
      <form
        onSubmit={(e) => void handleSaveConfig(e)}
        className="rounded-xl border border-hairline bg-surface-1 p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-hairline/60">
          <div className="space-y-1">
            <h2 className="text-[15px] font-medium text-ink">
              NIC e-Invoice &amp; e-Way Bill
            </h2>
            <p className="text-[13px] text-ink-subtle">
              Connect Sandbox or live ClearTax / MasterGST credentials for IRN and e-Way Bill generation.
            </p>
          </div>
          <Badge variant={environment === 'PRODUCTION' ? 'success' : 'neutral'} size="sm">
            {statusLabel}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 py-5 items-end">
          <Select
            label="GSP provider"
            value={provider}
            onChange={(val) => setProvider(val)}
            options={[
              { value: 'SANDBOX', label: 'Built-in NIC Sandbox' },
              { value: 'CLEARTAX', label: 'ClearTax GSP' },
              { value: 'MASTERGST', label: 'MasterGST GSP' },
            ]}
          />
          <Select
            label="Environment"
            value={environment}
            onChange={(val) => setEnvironment(val)}
            options={[
              { value: 'SANDBOX', label: 'Sandbox' },
              { value: 'PRODUCTION', label: 'Production' },
            ]}
          />
          <Input
            label="Seller GSTIN"
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
            placeholder="27AABCU9603R1ZM"
            className="[&_input]:tabular-nums"
          />
          <Input
            label="API base URL"
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="https://api.cleartax.in/..."
          />
          <Input
            label="Client ID"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="GSP Client ID"
          />
          <Input
            label={hasClientSecret ? 'Client secret (saved)' : 'Client secret'}
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            placeholder={hasClientSecret ? 'Leave blank to keep existing' : 'GSP Client Secret'}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-hairline/60">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-tertiary">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            Credentials are stored securely per organization.
          </span>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="whitespace-nowrap shrink-0"
            disabled={savingConfig}
          >
            <Save className="h-3.5 w-3.5" />
            {savingConfig ? 'Saving...' : 'Save configuration'}
          </Button>
        </div>
      </form>
    </div>
  )
}

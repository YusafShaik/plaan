import { useMemo, useState } from 'react'
import { Check, FileText, RotateCcw, Sparkles } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { Switch } from '../../components/ui/Switch'
import { Badge } from '../../components/ui/Badge'
import { useAuth } from '../../hooks/useAuth'
import { orgConfigService } from '../../services/orgConfigService'
import { isOrgAdminUser } from '../../lib/moduleAccess'
import { toast } from '../../lib/feedback'
import { cn } from '../../lib/cn'
import type { PdfDensity, PdfPageSize, PdfStylePreset, PdfTemplateConfig } from '../../types/config'

export interface PdfDocTypeMeta {
  key: string
  label: string
  group: string
  sampleNumber: string
  sampleStatus: string
  sampleCounterparty: string
  sampleTotal: string
  sampleSubtitle: string
}

export const PDF_DOCUMENT_TYPES: PdfDocTypeMeta[] = [
  {
    key: 'PURCHASE_ORDER',
    label: 'Purchase Order',
    group: 'Procurement',
    sampleNumber: 'PO-020',
    sampleStatus: 'Issued',
    sampleCounterparty: 'Sri Timber Traders',
    sampleTotal: '₹12,980.00',
    sampleSubtitle: 'Supplier order & delivery schedule',
  },
  {
    key: 'GOODS_RECEIPT',
    label: 'Goods Receipt Note',
    group: 'Procurement',
    sampleNumber: 'GRN-015',
    sampleStatus: 'Posted',
    sampleCounterparty: 'Apex Hardware & Fasteners',
    sampleTotal: '240 Nos',
    sampleSubtitle: 'Warehouse inward receipt',
  },
  {
    key: 'SUPPLIER_RFQ',
    label: 'Request for Quotation',
    group: 'Procurement',
    sampleNumber: 'RFQ-008',
    sampleStatus: 'Open',
    sampleCounterparty: 'Nagur Woods',
    sampleTotal: '3 Items',
    sampleSubtitle: 'Vendor quote solicitation',
  },
  {
    key: 'PURCHASE_DEBIT_NOTE',
    label: 'Purchase Debit Note (RTV)',
    group: 'Procurement',
    sampleNumber: 'DN-004',
    sampleStatus: 'Posted',
    sampleCounterparty: 'National Polymers Ltd',
    sampleTotal: '₹2,450.00',
    sampleSubtitle: 'Return-to-vendor tax debit',
  },
  {
    key: 'SALES_ORDER',
    label: 'Sales Order',
    group: 'Sales & Dispatch',
    sampleNumber: 'SO-012',
    sampleStatus: 'Confirmed',
    sampleCounterparty: 'Basha Retail Co.',
    sampleTotal: '₹48,500.00',
    sampleSubtitle: 'Customer commitment & fulfillment',
  },
  {
    key: 'SALES_QUOTATION',
    label: 'Sales Quotation',
    group: 'Sales & Dispatch',
    sampleNumber: 'QT-009 · Rev 1',
    sampleStatus: 'Sent',
    sampleCounterparty: 'Basha Retail Co.',
    sampleTotal: '₹48,500.00',
    sampleSubtitle: 'Commercial price proposal',
  },
  {
    key: 'DISPATCH_ORDER',
    label: 'Delivery Challan / Packing Slip',
    group: 'Sales & Dispatch',
    sampleNumber: 'DSP-019',
    sampleStatus: 'Dispatched',
    sampleCounterparty: 'Basha Retail Co.',
    sampleTotal: '18 Cartons',
    sampleSubtitle: 'Outward shipment & packing list',
  },
  {
    key: 'SALES_INVOICE',
    label: 'Sales Invoice',
    group: 'Finance',
    sampleNumber: 'INV-104',
    sampleStatus: 'Posted',
    sampleCounterparty: 'Basha Retail Co.',
    sampleTotal: '₹57,230.00',
    sampleSubtitle: 'Tax invoice & GST summary',
  },
  {
    key: 'PURCHASE_INVOICE',
    label: 'Purchase Invoice',
    group: 'Finance',
    sampleNumber: 'PINV-082',
    sampleStatus: 'Posted',
    sampleCounterparty: 'Sri Timber Traders',
    sampleTotal: '₹15,316.40',
    sampleSubtitle: 'Vendor bill & input credit',
  },
  {
    key: 'CUSTOMER_RECEIPT',
    label: 'Payment Receipt Advice',
    group: 'Finance',
    sampleNumber: 'REC-031',
    sampleStatus: 'Posted',
    sampleCounterparty: 'Basha Retail Co.',
    sampleTotal: '₹57,230.00',
    sampleSubtitle: 'Customer payment confirmation',
  },
  {
    key: 'SUPPLIER_PAYMENT',
    label: 'Remittance Advice',
    group: 'Finance',
    sampleNumber: 'PAY-027',
    sampleStatus: 'Posted',
    sampleCounterparty: 'Sri Timber Traders',
    sampleTotal: '₹15,316.40',
    sampleSubtitle: 'Supplier payout advice',
  },
  {
    key: 'PRODUCTION_ORDER',
    label: 'Production Job Traveler',
    group: 'Manufacturing',
    sampleNumber: 'MO-014',
    sampleStatus: 'In progress',
    sampleCounterparty: 'Assembly Line A',
    sampleTotal: '50 Units',
    sampleSubtitle: 'Shop-floor BOM & routing traveler',
  },
  {
    key: 'SUBCONTRACT_CHALLAN',
    label: 'GST Section 143 Job-Work Challan',
    group: 'Manufacturing',
    sampleNumber: 'JW-006',
    sampleStatus: 'Issued',
    sampleCounterparty: 'Precision Anodizers',
    sampleTotal: '120 Kg',
    sampleSubtitle: 'Outward job-work movement',
  },
  {
    key: 'INCOMING_INSPECTION',
    label: 'Incoming Inspection Report',
    group: 'Quality & Inventory',
    sampleNumber: 'IQC-005',
    sampleStatus: 'Passed',
    sampleCounterparty: 'Sri Timber Traders',
    sampleTotal: '100% Yield',
    sampleSubtitle: 'Inward QC checklist & test results',
  },
  {
    key: 'FINISHED_GOODS_INSPECTION',
    label: 'Final QC & Certificate of Analysis',
    group: 'Quality & Inventory',
    sampleNumber: 'FQC-002',
    sampleStatus: 'Passed',
    sampleCounterparty: 'Main Warehouse',
    sampleTotal: '100% Yield',
    sampleSubtitle: 'Finished goods COA release',
  },
  {
    key: 'INVENTORY_VALUATION',
    label: 'Inventory Valuation Report',
    group: 'Quality & Inventory',
    sampleNumber: 'FIFO',
    sampleStatus: 'Snapshot',
    sampleCounterparty: 'All Warehouses',
    sampleTotal: '₹4,82,190.00',
    sampleSubtitle: 'Stock on hand & valuation ledger',
  },
]

const ACCENT_SWATCHES = [
  { label: 'Mercury Indigo', value: '#5266eb' },
  { label: 'Mercury Ink', value: '#272735' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Crimson', value: '#e11d48' },
]

export const DEFAULT_PDF_TEMPLATE: PdfTemplateConfig = {
  stylePreset: 'MERCURY',
  accentColor: '#5266eb',
  pageSize: 'A4',
  density: 'COMFORTABLE',
  customTitle: null,
  footerNote: null,
  showStatus: true,
  showOrgMeta: true,
  showHeroCallout: true,
  showNotes: true,
  showSignatures: true,
}

export function PdfStudioPage() {
  const { user, organization, orgConfig, refreshOrgConfig } = useAuth()
  const isAdmin = isOrgAdminUser(user)
  const settings = orgConfig?.workspaceSettings

  const [selectedKey, setSelectedKey] = useState<string>(PDF_DOCUMENT_TYPES[0].key)
  const [draftMap, setDraftMap] = useState<Record<string, PdfTemplateConfig>>(
    () => settings?.pdfTemplates ?? {}
  )
  const [saving, setSaving] = useState(false)

  const selectedMeta =
    PDF_DOCUMENT_TYPES.find((d) => d.key === selectedKey) ?? PDF_DOCUMENT_TYPES[0]

  const currentTemplate: PdfTemplateConfig = {
    ...DEFAULT_PDF_TEMPLATE,
    ...(draftMap[selectedKey] ?? {}),
  }

  const groups = useMemo(() => {
    const map = new Map<string, PdfDocTypeMeta[]>()
    for (const item of PDF_DOCUMENT_TYPES) {
      const list = map.get(item.group) ?? []
      list.push(item)
      map.set(item.group, list)
    }
    return Array.from(map.entries())
  }, [])

  const updateCurrent = (patch: Partial<PdfTemplateConfig>) => {
    setDraftMap((prev) => ({
      ...prev,
      [selectedKey]: {
        ...DEFAULT_PDF_TEMPLATE,
        ...(prev[selectedKey] ?? {}),
        ...patch,
      },
    }))
  }

  const resetCurrent = () => {
    setDraftMap((prev) => {
      const next = { ...prev }
      delete next[selectedKey]
      return next
    })
  }

  const applyCurrentToAll = () => {
    const next: Record<string, PdfTemplateConfig> = {}
    for (const doc of PDF_DOCUMENT_TYPES) {
      next[doc.key] = {
        ...currentTemplate,
        customTitle: null,
      }
    }
    setDraftMap(next)
    toast.success('Applied style & layout to all 16 PDF types (save to persist)')
  }

  const handleSave = async () => {
    if (!isAdmin) return
    setSaving(true)
    try {
      await orgConfigService.updateOwnConfig({
        workspaceSettings: {
          supplierCodePrefix: settings?.supplierCodePrefix ?? 'SUP-',
          warehouseCodePrefix: settings?.warehouseCodePrefix ?? 'WH-',
          taxEnabled: settings?.taxEnabled ?? false,
          gstin: settings?.gstin ?? null,
          defaultGstPercent: settings?.defaultGstPercent ?? null,
          pdfTemplates: draftMap,
        },
      })
      await refreshOrgConfig()
      toast.success('PDF template settings saved')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save PDF templates.')
    } finally {
      setSaving(false)
    }
  }

  const isCompact =
    currentTemplate.density === 'COMPACT' || currentTemplate.stylePreset === 'COMPACT'
  const isClassic = currentTemplate.stylePreset === 'CLASSIC'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-medium text-ink">PDF Studio</h2>
          <p className="text-[12.5px] text-ink-tertiary">
            Customize Mercury-style PDF downloads per document type across your workspace.
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={applyCurrentToAll}
              disabled={saving}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Apply style to all
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSave}
              isLoading={saving}
            >
              Save templates
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Document Type Selector */}
        <aside className="lg:col-span-3 rounded-lg border border-hairline bg-surface-1 p-2.5 space-y-3">
          {groups.map(([groupName, items]) => (
            <div key={groupName} className="space-y-1">
              <p className="px-2 pt-1 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
                {groupName}
              </p>
              {items.map((item) => {
                const isSelected = item.key === selectedKey
                const isCustomized = Boolean(draftMap[item.key])
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-primary-soft text-primary font-medium'
                        : 'text-ink-subtle hover:bg-surface-2 hover:text-ink'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {isCustomized && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                        title="Customized"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </aside>

        {/* Center: Live Mercury PDF Playground */}
        <div className="lg:col-span-6 rounded-lg border border-hairline bg-surface-2/60 p-4 sm:p-6">
          <div className="mb-3 flex items-center justify-between text-[11.5px] text-ink-tertiary">
            <span>
              Live sheet · {currentTemplate.pageSize} ·{' '}
              {currentTemplate.stylePreset.toLowerCase()}
            </span>
            <span>Changes apply directly to PDF downloads</span>
          </div>

          <div
            className={cn(
              'relative mx-auto w-full max-w-[560px] rounded-md border border-hairline bg-white text-[#272735] shadow-[0_8px_28px_-8px_rgba(15,23,42,0.12)] transition-all',
              isCompact ? 'p-6 space-y-4 text-[11px]' : 'p-8 space-y-5 text-[12px]'
            )}
          >
            {isClassic && (
              <div
                className="absolute inset-x-0 top-0 h-1 rounded-t-md"
                style={{ backgroundColor: currentTemplate.accentColor }}
              />
            )}

            {/* Header */}
            <div
              className={cn(
                'flex items-start justify-between gap-4',
                isClassic && 'border-b pb-3.5'
              )}
              style={isClassic ? { borderColor: currentTemplate.accentColor } : undefined}
            >
              <div className="space-y-0.5">
                <h3
                  className={cn(
                    'font-semibold tracking-[-0.02em] text-[#171721]',
                    isCompact ? 'text-[17px]' : 'text-[20px]'
                  )}
                >
                  {currentTemplate.customTitle?.trim() || selectedMeta.label}
                </h3>
                <p className="font-medium text-[#545764] text-[11.5px]">
                  {organization?.name || 'Basha Industries'}
                </p>
                <p className="text-[#8a8f9e] text-[10.5px]">{selectedMeta.sampleSubtitle}</p>
                {currentTemplate.showOrgMeta && (
                  <p className="text-[#8a8f9e] text-[10px]">
                    GSTIN: {settings?.gstin || '37AAAAA0000A1Z5'} · Currency:{' '}
                    {organization?.baseCurrency || 'INR'}
                  </p>
                )}
              </div>

              <div className="text-right space-y-1 shrink-0">
                <p className="text-[10px] text-[#8a8f9e]">Document number</p>
                <p
                  className="font-semibold tabular-nums text-[12px]"
                  style={{ color: currentTemplate.accentColor }}
                >
                  {selectedMeta.sampleNumber}
                </p>
                {currentTemplate.showStatus && (
                  <div className="pt-0.5">
                    <Badge variant="info" size="sm">
                      {selectedMeta.sampleStatus}
                    </Badge>
                  </div>
                )}
              </div>
            </div>

            {/* Hero Callout */}
            {currentTemplate.showHeroCallout && (
              <div className="font-semibold text-[13.5px] text-[#171721] tabular-nums">
                {selectedMeta.sampleTotal}{' '}
                <span className="font-normal text-[#6f7482] text-[11.5px]">
                  · {selectedMeta.sampleCounterparty}
                </span>
              </div>
            )}

            {/* Meta + Parties */}
            <div className="grid grid-cols-2 gap-4 rounded-md border border-[#eceef2] bg-[#fafbfc] p-3">
              <div>
                <p className="text-[9.5px] uppercase tracking-[0.04em] text-[#8a8f9e]">
                  Issued by
                </p>
                <p className="font-medium text-[#171721] mt-0.5">
                  {organization?.name || 'Basha Industries'}
                </p>
                <p className="text-[10.5px] text-[#6f7482]">Main Warehouse</p>
              </div>
              <div>
                <p className="text-[9.5px] uppercase tracking-[0.04em] text-[#8a8f9e]">
                  Counterparty / Ref
                </p>
                <p className="font-medium text-[#171721] mt-0.5">
                  {selectedMeta.sampleCounterparty}
                </p>
                <p className="text-[10.5px] text-[#6f7482]">19 Dec 2026</p>
              </div>
            </div>

            {/* Sample Line Items */}
            <div className="border-t border-b border-[#e4e4ea] divide-y divide-[#f1f2f5]">
              <div className="grid grid-cols-12 py-1.5 text-[10px] font-medium text-[#8a8f9e]">
                <span className="col-span-6">Item</span>
                <span className="col-span-2 text-right">Qty</span>
                <span className="col-span-2 text-right">Rate</span>
                <span className="col-span-2 text-right">Total</span>
              </div>
              <div
                className={cn(
                  'grid grid-cols-12 text-[#272735] tabular-nums',
                  isCompact ? 'py-1.5' : 'py-2.5'
                )}
              >
                <span className="col-span-6 font-medium">Aluminium Sheet 1mm</span>
                <span className="col-span-2 text-right text-[#6f7482]">10</span>
                <span className="col-span-2 text-right text-[#6f7482]">₹1,100</span>
                <span className="col-span-2 text-right font-medium">₹11,000</span>
              </div>
              <div
                className={cn(
                  'grid grid-cols-12 text-[#272735] tabular-nums',
                  isCompact ? 'py-1.5' : 'py-2.5'
                )}
              >
                <span className="col-span-6 font-medium">Freight &amp; GST (18%)</span>
                <span className="col-span-2 text-right text-[#6f7482]">—</span>
                <span className="col-span-2 text-right text-[#6f7482]">—</span>
                <span className="col-span-2 text-right font-medium">₹1,980</span>
              </div>
            </div>

            {/* Notes & Totals */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                {currentTemplate.showNotes && (
                  <div>
                    <p className="text-[10px] text-[#8a8f9e]">Notes &amp; terms</p>
                    <p className="text-[10.5px] text-[#545764] mt-0.5">
                      Inspect goods on arrival. Standard Net 30 settlement applies.
                    </p>
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className="text-[10px] text-[#8a8f9e]">Document total</p>
                <p className="font-semibold text-[13px] tabular-nums text-[#171721]">
                  {selectedMeta.sampleTotal}
                </p>
              </div>
            </div>

            {/* Signatures */}
            {currentTemplate.showSignatures && (
              <div className="grid grid-cols-2 gap-8 pt-4">
                <div className="border-t border-[#e4e4ea] pt-1 text-[10px] text-[#8a8f9e]">
                  Prepared by
                </div>
                <div className="border-t border-[#e4e4ea] pt-1 text-[10px] text-[#8a8f9e]">
                  Authorized signatory
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="border-t border-[#e4e4ea] pt-2 flex items-center justify-between text-[9.5px] text-[#8a8f9e]">
              <span className="truncate">
                {organization?.name || 'Basha Industries'} · {selectedMeta.sampleNumber}
                {currentTemplate.footerNote?.trim()
                  ? ` — ${currentTemplate.footerNote.trim()}`
                  : ''}
              </span>
              <span className="shrink-0">Page 1 of 1</span>
            </div>
          </div>
        </div>

        {/* Right: Inspector Controls */}
        <aside className="lg:col-span-3 rounded-lg border border-hairline bg-surface-1 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-medium text-ink truncate">
              {selectedMeta.label}
            </h3>
            {isAdmin && draftMap[selectedKey] && (
              <button
                type="button"
                onClick={resetCurrent}
                className="inline-flex items-center gap-1 text-[11.5px] text-ink-tertiary hover:text-ink cursor-pointer"
                title="Reset to Mercury default"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <Select
            label="Style preset"
            value={currentTemplate.stylePreset}
            searchable={false}
            disabled={!isAdmin || saving}
            options={[
              { value: 'MERCURY', label: 'Mercury Clean' },
              { value: 'CLASSIC', label: 'Mercury Classic (accent bar)' },
              { value: 'COMPACT', label: 'Mercury Compact' },
            ]}
            onChange={(val) => updateCurrent({ stylePreset: val as PdfStylePreset })}
          />

          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-ink-subtle">
              Accent color
            </span>
            <div className="flex items-center gap-2">
              {ACCENT_SWATCHES.map((swatch) => {
                const active =
                  currentTemplate.accentColor.toLowerCase() === swatch.value.toLowerCase()
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    disabled={!isAdmin || saving}
                    onClick={() => updateCurrent({ accentColor: swatch.value })}
                    title={swatch.label}
                    aria-label={swatch.label}
                    className={cn(
                      'h-6 w-6 rounded-full flex items-center justify-center border transition-transform cursor-pointer',
                      active ? 'ring-2 ring-offset-2 ring-ink/30 scale-105' : 'border-hairline'
                    )}
                    style={{ backgroundColor: swatch.value }}
                  >
                    {active && <Check className="h-3 w-3 text-white stroke-[2.5]" />}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Select
              label="Page size"
              value={currentTemplate.pageSize}
              searchable={false}
              disabled={!isAdmin || saving}
              options={[
                { value: 'A4', label: 'A4' },
                { value: 'LETTER', label: 'Letter' },
              ]}
              onChange={(val) => updateCurrent({ pageSize: val as PdfPageSize })}
            />
            <Select
              label="Density"
              value={currentTemplate.density}
              searchable={false}
              disabled={!isAdmin || saving}
              options={[
                { value: 'COMFORTABLE', label: 'Comfortable' },
                { value: 'COMPACT', label: 'Compact' },
              ]}
              onChange={(val) => updateCurrent({ density: val as PdfDensity })}
            />
          </div>

          <Input
            label="Custom heading"
            value={currentTemplate.customTitle ?? ''}
            onChange={(e) => updateCurrent({ customTitle: e.target.value })}
            placeholder={selectedMeta.label}
            disabled={!isAdmin || saving}
          />

          <Input
            label="Footer note"
            value={currentTemplate.footerNote ?? ''}
            onChange={(e) => updateCurrent({ footerNote: e.target.value })}
            placeholder="e.g. Subject to local jurisdiction"
            disabled={!isAdmin || saving}
          />

          <div className="space-y-2.5 border-t border-hairline pt-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-ink-tertiary">
              Visible sections
            </p>
            <Switch
              label="Status badge"
              checked={currentTemplate.showStatus}
              onCheckedChange={(v) => updateCurrent({ showStatus: v })}
              disabled={!isAdmin || saving}
            />
            <Switch
              label="Org GSTIN & metadata"
              checked={currentTemplate.showOrgMeta}
              onCheckedChange={(v) => updateCurrent({ showOrgMeta: v })}
              disabled={!isAdmin || saving}
            />
            <Switch
              label="Hero amount callout"
              checked={currentTemplate.showHeroCallout}
              onCheckedChange={(v) => updateCurrent({ showHeroCallout: v })}
              disabled={!isAdmin || saving}
            />
            <Switch
              label="Notes & terms"
              checked={currentTemplate.showNotes}
              onCheckedChange={(v) => updateCurrent({ showNotes: v })}
              disabled={!isAdmin || saving}
            />
            <Switch
              label="Signature block"
              checked={currentTemplate.showSignatures}
              onCheckedChange={(v) => updateCurrent({ showSignatures: v })}
              disabled={!isAdmin || saving}
            />
          </div>
        </aside>
      </div>
    </div>
  )
}

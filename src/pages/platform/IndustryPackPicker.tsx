import { Check } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { cn } from '../../lib/cn'
import type { IndustryPackSummary } from '../../types/config'

export interface IndustryPackPickerProps {
  packs: IndustryPackSummary[]
  value: string
  onChange: (packId: string) => void
  allowNone?: boolean
  noneLabel?: string
  disabled?: boolean
}

const PACK_HIGHLIGHT: Record<string, string> = {
  ENGINEERING_ETO: 'ETO · Strict QC',
  PRECISION_JOB_SHOP: 'CNC · Strict QC',
  PROCESS_FOOD: 'Lot required',
}

export function IndustryPackPicker({
  packs,
  value,
  onChange,
  allowNone = false,
  noneLabel = 'Custom / Generic starter (no pack)',
  disabled = false,
}: IndustryPackPickerProps) {
  return (
    <div className="space-y-2">
      {allowNone && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('')}
          className={cn(
            'w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer disabled:opacity-60',
            value === ''
              ? 'border-primary bg-primary/5 text-ink font-medium'
              : 'border-hairline bg-surface-1 text-ink-subtle hover:border-hairline-strong hover:text-ink'
          )}
        >
          <span>{noneLabel}</span>
          {value === '' && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
        </button>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-0.5">
        {packs.map((pack) => {
          const selected = value === pack.id
          const highlight = PACK_HIGHLIGHT[pack.id]
          return (
            <button
              key={pack.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(pack.id)}
              className={cn(
                'flex flex-col justify-between gap-1.5 rounded-lg border p-3 text-left transition-colors cursor-pointer disabled:opacity-60',
                selected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                  : 'border-hairline bg-surface-1 hover:border-hairline-strong'
              )}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink leading-snug">
                    {pack.label}
                  </span>
                  {selected ? (
                    <Check className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                  ) : highlight ? (
                    <Badge variant="info" size="sm">
                      {highlight}
                    </Badge>
                  ) : null}
                </div>
                <p className="text-[11.5px] text-ink-subtle leading-relaxed line-clamp-2">
                  {pack.description}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1 text-[11px] text-ink-tertiary tabular-nums">
                <span>{pack.fieldCount} fields</span>
                <span>·</span>
                <span>{pack.metricCount} KPIs</span>
                <span>·</span>
                <span className="truncate">{pack.flowPreset.replace(/_/g, ' ')}</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

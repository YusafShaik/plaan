import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from './Button'
import { Input } from './Input'
import { toast } from '../../lib/feedback'
import { traceabilityService } from '../../services/traceabilityService'
import { masterDataService } from '../../services/masterDataService'
import type { StockSerial } from '../../types/traceability'
import type { ItemTrackingMode } from '../../types/masterData'

export interface ItemLotPolicy {
  showLot: boolean
  requireLot: boolean
  showExpiry: boolean
  requireExpiry: boolean
}

export function resolveItemLotPolicy(
  itemMode?: ItemTrackingMode,
  _orgLotTracking?: 'NONE' | 'OPTIONAL' | 'REQUIRED'
): ItemLotPolicy {
  switch (itemMode) {
    case 'LOT':
      return { showLot: true, requireLot: true, showExpiry: false, requireExpiry: false }
    case 'EXPIRY':
      return { showLot: false, requireLot: false, showExpiry: true, requireExpiry: true }
    case 'LOT_EXPIRY':
      return { showLot: true, requireLot: true, showExpiry: true, requireExpiry: true }
    case 'OPTIONAL':
      return { showLot: true, requireLot: false, showExpiry: true, requireExpiry: false }
    case 'NONE':
    case 'SERIAL':
    default:
      return { showLot: false, requireLot: false, showExpiry: false, requireExpiry: false }
  }
}

export function useItemTrackingModes(isOpen: boolean) {
  const [modes, setModes] = useState<Record<number, ItemTrackingMode>>({})

  useEffect(() => {
    if (!isOpen) return
    masterDataService
      .getItems({ size: 500 })
      .then((page) => {
        const next: Record<number, ItemTrackingMode> = {}
        page.content.forEach((item) => {
          if (item.trackingMode) next[item.id] = item.trackingMode
        })
        setModes(next)
      })
      .catch(() => {})
  }, [isOpen])

  return modes
}

export interface SerialNumbersInputProps {
  itemId: number
  warehouseId?: number
  expectedCount: number
  value: string[]
  onChange: (serials: string[]) => void
  mode: 'CREATE' | 'PICK_AVAILABLE'
  label?: string
}

export function SerialNumbersInput({
  itemId,
  warehouseId,
  expectedCount,
  value,
  onChange,
  mode,
  label = 'Serial numbers',
}: SerialNumbersInputProps) {
  const [available, setAvailable] = useState<StockSerial[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const [text, setText] = useState(() => value.join(', '))

  useEffect(() => {
    const joined = value.join(', ')
    setText((prev) => {
      const prevParsed = prev
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      return prevParsed.join(',') === value.join(',') ? prev : joined
    })
  }, [value])

  useEffect(() => {
    if (mode !== 'PICK_AVAILABLE' || !itemId) return
    traceabilityService
      .listSerials({ itemId, warehouseId, status: 'IN_STOCK' })
      .then(setAvailable)
      .catch(() => setAvailable([]))
  }, [mode, itemId, warehouseId])

  const handleGenerate = async () => {
    const count = Math.max(1, Math.round(expectedCount || 1))
    setIsGenerating(true)
    try {
      const list = await traceabilityService.generateSerials(itemId, count)
      onChange(list)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate serials')
    } finally {
      setIsGenerating(false)
    }
  }

  const togglePick = (sn: string) => {
    if (value.includes(sn)) {
      onChange(value.filter((x) => x !== sn))
    } else {
      onChange([...value, sn])
    }
  }

  return (
    <div className="space-y-1.5 rounded-md border border-hairline/70 bg-surface-1/70 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-ink-subtle">
          {label} ({value.length}
          {expectedCount > 0 ? ` / ${expectedCount} req` : ''})
        </span>
        {mode === 'CREATE' && expectedCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            isLoading={isGenerating}
            onClick={() => void handleGenerate()}
          >
            <Sparkles className="h-3 w-3" />
            Auto-generate ({expectedCount})
          </Button>
        )}
      </div>

      {mode === 'PICK_AVAILABLE' && available.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {available.map((s) => {
            const active = value.includes(s.serialNumber)
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => togglePick(s.serialNumber)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium tabular-nums border cursor-pointer transition-colors ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-hairline bg-surface-2 text-ink-subtle hover:text-ink'
                }`}
              >
                {s.serialNumber}
              </button>
            )
          })}
        </div>
      )}

      <Input
        dense
        value={text}
        onChange={(e) => {
          const raw = e.target.value
          setText(raw)
          onChange(
            raw
              .split(/[,\n]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          )
        }}
        placeholder="Comma-separated serials, e.g. SN-0001, SN-0002"
        className="[&_input]:tabular-nums text-xs"
      />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Select } from './Select'
import { warehouseBinService } from '../../services/warehouseBinService'
import type { WarehouseBin } from '../../types/warehouseBins'

export function useWarehouseBins(warehouseId: number | null | undefined, enabled = true) {
  const [bins, setBins] = useState<WarehouseBin[]>([])

  useEffect(() => {
    if (!enabled || !warehouseId) {
      Promise.resolve().then(() => setBins([]))
      return
    }
    let cancelled = false
    warehouseBinService
      .listBins(warehouseId, true)
      .then((list) => {
        if (!cancelled) setBins(list)
      })
      .catch(() => {
        if (!cancelled) setBins([])
      })
    return () => {
      cancelled = true
    }
  }, [warehouseId, enabled])

  return bins
}

export interface BinSelectProps {
  bins: WarehouseBin[]
  value: number | null | undefined
  onChange: (binId: number | null) => void
  label?: string
  placeholder?: string
  disabled?: boolean
}

export function BinSelect({
  bins,
  value,
  onChange,
  label = 'Bin',
  placeholder = 'Warehouse default (no bin)',
  disabled,
}: BinSelectProps) {
  if (bins.length === 0) return null

  return (
    <Select
      label={label}
      value={value != null ? String(value) : ''}
      onChange={(v) => onChange(v ? Number(v) : null)}
      disabled={disabled}
      placeholder={placeholder}
      options={[
        { value: '', label: placeholder },
        ...bins.map((b) => ({
          value: String(b.id),
          label: b.fullLocationCode,
          meta: b.description || undefined,
        })),
      ]}
    />
  )
}

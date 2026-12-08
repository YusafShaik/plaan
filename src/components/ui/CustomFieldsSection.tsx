import { useEffect, useState } from 'react'
import { Input } from './Input'
import { Select } from './Select'
import { DateField } from './DateField'
import { orgConfigService } from '../../services/orgConfigService'
import type { CustomFieldDefinition, CustomFieldEntityType } from '../../types/config'

export function CustomFieldsSection({
  entityType,
  values,
  onChange,
}: {
  entityType: CustomFieldEntityType
  values: Record<string, unknown>
  onChange: (next: Record<string, unknown>) => void
}) {
  const [defs, setDefs] = useState<CustomFieldDefinition[]>([])

  useEffect(() => {
    let active = true
    orgConfigService
      .getCustomFields(entityType)
      .then((res) => {
        if (active) setDefs(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [entityType])

  if (defs.length === 0) return null

  const setField = (key: string, val: unknown) => {
    onChange({ ...values, [key]: val })
  }

  return (
    <div className="space-y-3 border-t border-hairline pt-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
        Custom fields
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {defs.map((def) => {
          const raw = values[def.fieldKey]
          const strVal = raw !== undefined && raw !== null ? String(raw) : ''
          const reqLabel = def.required ? `${def.label} *` : def.label

          if (def.fieldType === 'SELECT') {
            return (
              <Select
                key={def.id}
                label={reqLabel}
                value={strVal}
                options={def.options.map((opt) => ({ value: opt, label: opt }))}
                onChange={(val) => setField(def.fieldKey, val)}
                placeholder={`Select ${def.label.toLowerCase()}...`}
              />
            )
          }
          if (def.fieldType === 'DATE') {
            return (
              <DateField
                key={def.id}
                label={reqLabel}
                value={strVal}
                onChange={(e) => setField(def.fieldKey, e.target.value)}
              />
            )
          }
          if (def.fieldType === 'BOOLEAN') {
            return (
              <label
                key={def.id}
                className="flex items-center gap-2.5 rounded-md border border-hairline bg-surface-1 px-3.5 py-3 text-sm text-ink cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={raw === true || strVal === 'true'}
                  onChange={(e) => setField(def.fieldKey, e.target.checked)}
                  className="h-4 w-4 accent-primary cursor-pointer"
                />
                <span>{reqLabel}</span>
              </label>
            )
          }
          return (
            <Input
              key={def.id}
              label={reqLabel}
              type={def.fieldType === 'NUMBER' ? 'number' : 'text'}
              step={def.fieldType === 'NUMBER' ? 'any' : undefined}
              value={strVal}
              onChange={(e) => setField(def.fieldKey, e.target.value)}
              placeholder={`Enter ${def.label.toLowerCase()}...`}
            />
          )
        })}
      </div>
    </div>
  )
}

export function CustomFieldsReadOnly({
  entityType,
  values,
}: {
  entityType: CustomFieldEntityType
  values?: Record<string, unknown>
}) {
  const [defs, setDefs] = useState<CustomFieldDefinition[]>([])

  useEffect(() => {
    let active = true
    orgConfigService
      .getCustomFields(entityType)
      .then((res) => {
        if (active) setDefs(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [entityType])

  if (!values || Object.keys(values).length === 0) return null
  const labelMap = new Map(defs.map((d) => [d.fieldKey, d.label]))

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg border border-hairline bg-surface-2/60 p-4 text-xs">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <p className="text-ink-subtle">{labelMap.get(k) || k}</p>
          <p className="mt-1 font-medium text-ink">
            {v === true ? 'Yes' : v === false ? 'No' : String(v ?? '—')}
          </p>
        </div>
      ))}
    </div>
  )
}

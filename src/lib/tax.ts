export type GstMode = 'INTRASTATE' | 'INTERSTATE' | 'UNKNOWN'

export interface GstBreakdown {
  mode: GstMode
  label: string
  cgst: number
  sgst: number
  igst: number
  total: number
  orgStateCode: string | null
  partyStateCode: string | null
}

/** GSTIN starts with 2-digit state code (e.g. 27 = Maharashtra). */
export function stateCodeFromGstin(gstin?: string | null): string | null {
  if (!gstin) return null
  const cleaned = gstin.trim().toUpperCase()
  if (cleaned.length < 2) return null
  const code = cleaned.slice(0, 2)
  return /^\d{2}$/.test(code) ? code : null
}

export function resolveGstMode(
  orgGstin?: string | null,
  partyGstin?: string | null
): GstMode {
  const org = stateCodeFromGstin(orgGstin)
  const party = stateCodeFromGstin(partyGstin)
  if (!org || !party) return 'UNKNOWN'
  return org === party ? 'INTRASTATE' : 'INTERSTATE'
}

export function splitGstAmount(totalTax: number): { cgst: number; sgst: number; total: number } {
  const safe = Number.isFinite(totalTax) && totalTax > 0 ? totalTax : 0
  const cgst = Number((safe / 2).toFixed(2))
  const sgst = Number((safe - cgst).toFixed(2))
  return { cgst, sgst, total: Number((cgst + sgst).toFixed(2)) }
}

export function resolveGstBreakdown(
  totalTax: number,
  orgGstin?: string | null,
  partyGstin?: string | null
): GstBreakdown {
  const safe = Number.isFinite(totalTax) && totalTax > 0 ? totalTax : 0
  const total = Number(safe.toFixed(2))
  const mode = resolveGstMode(orgGstin, partyGstin)
  const orgStateCode = stateCodeFromGstin(orgGstin)
  const partyStateCode = stateCodeFromGstin(partyGstin)

  if (mode === 'INTERSTATE') {
    return {
      mode,
      label: 'IGST',
      cgst: 0,
      sgst: 0,
      igst: total,
      total,
      orgStateCode,
      partyStateCode,
    }
  }

  // INTRASTATE or UNKNOWN (missing GSTIN) → CGST + SGST
  const half = splitGstAmount(total)
  return {
    mode,
    label: mode === 'INTRASTATE' ? 'CGST + SGST' : 'CGST + SGST (assumed)',
    cgst: half.cgst,
    sgst: half.sgst,
    igst: 0,
    total: half.total,
    orgStateCode,
    partyStateCode,
  }
}

export function formatGstBreakdownLine(
  breakdown: GstBreakdown,
  formatMoney: (amount: number) => string
): string {
  if (breakdown.mode === 'INTERSTATE') {
    return `IGST ${formatMoney(breakdown.igst)}`
  }
  return `CGST ${formatMoney(breakdown.cgst)} · SGST ${formatMoney(breakdown.sgst)}`
}

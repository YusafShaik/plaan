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

export interface HsnTaxSummary {
  hsnCode: string
  gstPercent: number
  taxableAmount: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalTaxAmount: number
}

export interface LineTaxPreview {
  hsnCode?: string | null
  grossAmount: number
  discountPercent: number
  discountAmount: number
  taxableAmount: number
  gstPercent: number
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  taxAmount: number
  lineTotal: number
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

/** UI preview mirroring TaxCalculationService.computeLine (server remains source of truth). */
export function computeLineTaxPreview(params: {
  hsnCode?: string | null
  quantity: number
  unitPrice: number
  discountPercent?: number | null
  discountAmount?: number | null
  gstPercent?: number | null
  mode: GstMode
}): LineTaxPreview {
  const qty = Number.isFinite(params.quantity) && params.quantity > 0 ? params.quantity : 0
  const price = Number.isFinite(params.unitPrice) && params.unitPrice >= 0 ? params.unitPrice : 0
  const gross = Number((qty * price).toFixed(2))

  let discPct = 0
  let discAmt = 0
  if (params.discountPercent != null && params.discountPercent > 0) {
    discPct = Math.min(100, Math.max(0, Number(params.discountPercent)))
    discAmt = Number(Math.min(gross, (gross * discPct) / 100).toFixed(2))
  } else if (params.discountAmount != null && params.discountAmount > 0) {
    discAmt = Number(Math.min(gross, params.discountAmount).toFixed(2))
    discPct = gross > 0 ? Number(((discAmt * 100) / gross).toFixed(2)) : 0
  }

  const taxableAmount = Number((gross - discAmt).toFixed(2))
  const gstPercent =
    params.gstPercent != null && Number.isFinite(params.gstPercent) && params.gstPercent >= 0
      ? Number(params.gstPercent.toFixed(2))
      : 0
  const lineTax = Number(((taxableAmount * gstPercent) / 100).toFixed(2))

  let cgstAmount = 0
  let sgstAmount = 0
  let igstAmount = 0
  if (params.mode === 'INTERSTATE') {
    igstAmount = lineTax
  } else {
    const split = splitGstAmount(lineTax)
    cgstAmount = split.cgst
    sgstAmount = split.sgst
  }

  return {
    hsnCode: params.hsnCode,
    grossAmount: gross,
    discountPercent: discPct,
    discountAmount: discAmt,
    taxableAmount,
    gstPercent,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxAmount: lineTax,
    lineTotal: Number((taxableAmount + lineTax).toFixed(2)),
  }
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

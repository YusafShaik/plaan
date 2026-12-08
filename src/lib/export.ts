import type { PageResponse } from '../types/masterData'

/** Escape a single CSV cell per RFC 4180. */
function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Trigger browser download of a UTF-8 CSV file. */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Fetch all filtered records (capped at 2000) so CSV exports never truncate to page 1. */
export async function fetchAllForExport<T>(
  fetchPage: (size: number) => Promise<PageResponse<T>>,
  totalElements?: number
): Promise<T[]> {
  const size = Math.min(Math.max(totalElements ?? 200, 100), 2000)
  const res = await fetchPage(size)
  return res.content
}

/** Download an authenticated backend PDF endpoint as an attachment. */
export async function downloadPdf(
  endpoint: string,
  filename: string,
  errorMessage = 'Failed to download PDF.'
): Promise<void> {
  const token = localStorage.getItem('plaan_token')
  const response = await fetch(`/api/v1${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) {
    throw new Error(errorMessage)
  }
  const blob = await response.blob()
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  document.body.appendChild(a)
  a.click()
  window.URL.revokeObjectURL(url)
  document.body.removeChild(a)
}

import { BarcodeFormat, EncodeHintType, QRCodeWriter } from '@zxing/library'
import ErrorCorrectionLevel from '@zxing/library/esm/core/qrcode/decoder/ErrorCorrectionLevel'

// Code 128B encoding patterns (11 modules per symbol: bar, space, bar, space, bar, space; stop has 13)
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
] as const

/** Generate a valid 13-digit GS1 in-store EAN-13 barcode (200 prefix + check digit). */
export function generateInternalBarcode(): string {
  const rand9 = String(Math.floor(100_000_000 + Math.random() * 900_000_000))
  const body = `200${rand9}`
  let sum = 0
  for (let i = 0; i < 12; i++) {
    sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3)
  }
  const check = (10 - (sum % 10)) % 10
  return `${body}${check}`
}

/** Encode an ASCII string into Code 128B SVG markup. */
export function buildCode128Svg(value: string, height = 48): string {
  const text = value.trim()
  if (!text) return ''

  const codes: number[] = [104] // Start B
  let checksum = 104
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i)
    const sym = charCode >= 32 && charCode <= 126 ? charCode - 32 : 0
    codes.push(sym)
    checksum += sym * (i + 1)
  }
  codes.push(checksum % 103)
  codes.push(106) // Stop

  const quiet = 10
  let x = quiet
  const rects: string[] = []
  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym]
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j])
      if (j % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${w}" height="${height}" fill="#111827"/>`)
      }
      x += w
    }
  }
  const totalWidth = x + quiet
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height}" width="100%" height="${height}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges">${rects.join('')}</svg>`
}

/** Encode a string into crisp QR code SVG markup with a standard 4-module quiet zone. */
export function buildQrSvg(value: string, size = 140): string {
  const text = value.trim()
  if (!text) return ''

  const hints = new Map<EncodeHintType, unknown>()
  hints.set(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M)
  hints.set(EncodeHintType.MARGIN, 0)

  const matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, hints)
  const w = matrix.getWidth()
  const h = matrix.getHeight()
  const quiet = 4
  const totalW = w + quiet * 2
  const totalH = h + quiet * 2
  const rects: string[] = [
    `<rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#ffffff"/>`,
  ]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (matrix.get(x, y)) {
        rects.push(`<rect x="${x + quiet}" y="${y + quiet}" width="1" height="1" fill="#111827"/>`)
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${size}" height="${size}" shape-rendering="crispEdges">${rects.join('')}</svg>`
}

/** Open a clean printable barcode or QR label window for the given item. */
export function printBarcodeLabel(opts: {
  code: string
  itemName: string
  itemCode?: string
  format?: 'BARCODE' | 'QR'
}): void {
  const format = opts.format ?? 'BARCODE'
  const svg =
    format === 'QR' ? buildQrSvg(opts.code, 140) : buildCode128Svg(opts.code, 52)
  if (!svg) return

  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const win = window.open('', '_blank', 'width=420,height=320')
  if (!win) return

  win.document.write(`<!doctype html>
<html>
<head>
  <title>${escapeHtml(opts.itemName)} — ${escapeHtml(opts.code)}</title>
  <style>
    @page { margin: 8mm; }
    body { font-family: Inter, system-ui, sans-serif; margin: 0; padding: 16px; display: flex; justify-content: center; }
    .label { width: 260px; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 14px; text-align: center; }
    .name { font-size: 13px; font-weight: 600; color: #111827; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font-size: 11px; color: #6b7280; margin-bottom: 8px; }
    .code { font-family: ui-monospace, monospace; font-size: 12px; color: #111827; margin-top: 4px; letter-spacing: 0.06em; }
  </style>
</head>
<body>
  <div class="label">
    <div class="name">${escapeHtml(opts.itemName)}</div>
    ${opts.itemCode ? `<div class="sub">${escapeHtml(opts.itemCode)}</div>` : ''}
    ${svg}
    <div class="code">${escapeHtml(opts.code)}</div>
  </div>
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`)
  win.document.close()
}

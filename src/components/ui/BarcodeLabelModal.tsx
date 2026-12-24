import { useState } from 'react'
import { Printer, QrCode, ScanBarcode } from 'lucide-react'
import { Button } from './Button'
import { Modal, ModalFooter, ModalHeader } from './Modal'
import { cn } from '../../lib/cn'
import { buildCode128Svg, buildQrSvg, printBarcodeLabel } from '../../lib/barcodeSvg'

export interface BarcodeLabelModalProps {
  isOpen: boolean
  onClose: () => void
  code: string
  itemName: string
  itemCode?: string
}

export function BarcodeLabelModal({
  isOpen,
  onClose,
  code,
  itemName,
  itemCode,
}: BarcodeLabelModalProps) {
  const [format, setFormat] = useState<'BARCODE' | 'QR'>('QR')

  const svg =
    format === 'QR' ? buildQrSvg(code, 180) : buildCode128Svg(code, 64)

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[400px] p-5 sm:p-6">
      <div className="space-y-4">
        <ModalHeader
          title={itemName || 'Item label'}
          subtitle={itemCode ? `${itemCode} · ${code}` : code}
          onClose={onClose}
        />

        <div className="flex items-center gap-1.5">
          {([
            { id: 'QR', label: 'QR code', icon: QrCode },
            { id: 'BARCODE', label: 'Barcode', icon: ScanBarcode },
          ] as const).map((opt) => {
            const Icon = opt.icon
            const active = format === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-3 text-ink border-hairline-strong'
                    : 'bg-surface-1 text-ink-subtle border-hairline hover:text-ink hover:bg-surface-2'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-hairline bg-white p-6">
          <div
            className="flex items-center justify-center w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p className="mt-3 text-xs font-mono text-ink tracking-wider tabular-nums">
            {code}
          </p>
        </div>

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() =>
              printBarcodeLabel({ code, itemName, itemCode, format })
            }
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Camera, ScanLine } from 'lucide-react'
import { Alert } from './Alert'
import { Button } from './Button'
import { Input } from './Input'
import { Modal, ModalFooter, ModalHeader } from './Modal'

export interface BarcodeScanFeedback {
  ok: boolean
  message: string
}

export interface BarcodeScannerModalProps {
  isOpen: boolean
  onClose: () => void
  onScan: (code: string) => void | BarcodeScanFeedback | Promise<BarcodeScanFeedback | void>
  title?: string
  subtitle?: string
  /** Keep scanner open after each scan (for cart / billing). */
  continuous?: boolean
}

export function BarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  title = 'Scan barcode',
  subtitle = 'Point your camera at a product barcode or enter it below.',
  continuous = false,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const manualRef = useRef<HTMLInputElement>(null)
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null)
  const onScanRef = useRef(onScan)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onScanRef.current = onScan
    onCloseRef.current = onClose
  }, [onScan, onClose])

  const [manualCode, setManualCode] = useState('')
  const [lastScanned, setLastScanned] = useState<string | null>(null)
  const [scanFeedback, setScanFeedback] = useState<BarcodeScanFeedback | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraReady, setCameraReady] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    let active = true
    let controls: IScannerControls | null = null

    const start = async () => {
      setCameraError(null)
      setCameraReady(false)
      setLastScanned(null)
      setScanFeedback(null)
      setManualCode('')

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          window.isSecureContext
            ? 'Camera access is unavailable in this browser. Enter or scan the code below.'
            : 'Camera requires HTTPS (or localhost). Open the app over HTTPS on mobile, or enter the code below.'
        )
        window.setTimeout(() => manualRef.current?.focus(), 60)
        return
      }

      const video = videoRef.current
      if (!video) return

      try {
        const hints = new Map<DecodeHintType, unknown>()
        hints.set(DecodeHintType.TRY_HARDER, true)
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.QR_CODE,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.ITF,
          BarcodeFormat.DATA_MATRIX,
        ])
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 120,
          delayBetweenScanSuccess: 1500,
        })
        controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          video,
          (result) => {
            if (!active || !result) return
            const raw = result.getText()?.trim()
            if (!raw) return
            const now = Date.now()
            const prev = lastCodeRef.current
            if (!prev || prev.code !== raw || now - prev.at > 1500) {
              lastCodeRef.current = { code: raw, at: now }
              setLastScanned(raw)
              try {
                navigator.vibrate?.(45)
              } catch {
                // Ignore vibration errors on unsupported browsers
              }
              void Promise.resolve(onScanRef.current(raw)).then((res) => {
                if (active && res) setScanFeedback(res)
              })
              if (!continuous) {
                onCloseRef.current()
              }
            }
          }
        )
        if (!active) {
          controls.stop()
          return
        }
        setCameraReady(true)
      } catch (err: unknown) {
        if (!active) return
        const msg = err instanceof Error ? err.message : ''
        setCameraError(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
            ? 'Camera permission denied. Allow camera access in browser settings or enter the barcode below.'
            : 'Could not start camera. Check camera permissions/availability or enter the barcode below.'
        )
        window.setTimeout(() => manualRef.current?.focus(), 60)
      }
    }

    void start()

    return () => {
      active = false
      controls?.stop()
    }
  }, [isOpen, continuous])

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const code = manualCode.trim()
    if (!code) return
    setLastScanned(code)
    const res = await onScan(code)
    if (res) setScanFeedback(res)
    setManualCode('')
    if (!continuous) {
      onClose()
    } else {
      manualRef.current?.focus()
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="!max-w-[460px] p-5 sm:p-6">
      <div className="space-y-4">
        <ModalHeader title={title} subtitle={subtitle} onClose={onClose} />

        {cameraError ? (
          <Alert variant="warning">{cameraError}</Alert>
        ) : (
          <div className="relative overflow-hidden rounded-lg border border-hairline bg-surface-2 aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {!cameraReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-ink-subtle bg-surface-2">
                <Camera className="h-5 w-5" />
                <span>Starting camera...</span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-6 rounded-md border border-white/60" />
          </div>
        )}

        {scanFeedback ? (
          <Alert variant={scanFeedback.ok ? 'success' : 'destructive'}>
            {scanFeedback.message}
          </Alert>
        ) : (
          lastScanned && (
            <p className="text-xs text-ink-subtle tabular-nums">
              Last scanned: <span className="font-medium text-ink">{lastScanned}</span>
            </p>
          )
        )}

        <form onSubmit={handleManualSubmit} className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              ref={manualRef}
              dense
              label="Or enter barcode / item number"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. 4, ITM-004, or EAN"
              className="tabular-nums"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={!manualCode.trim()}>
            <ScanLine className="h-3.5 w-3.5" />
            Use
          </Button>
        </form>

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {continuous ? 'Done' : 'Cancel'}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}

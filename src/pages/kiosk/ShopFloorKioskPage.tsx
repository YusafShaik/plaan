import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, CheckCircle2, Pause, Play, RefreshCw, ScanBarcode, Truck, Wifi, WifiOff } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Input } from '../../components/ui/Input'
import { MandrenMark } from '../../components/ui/MandrenLogo'
import { Alert } from '../../components/ui/Alert'
import { useAuth } from '../../hooks/useAuth'
import { manufacturingService } from '../../services/manufacturingService'
import { dispatchService } from '../../services/dispatchService'
import { enqueueKioskAction, flushKioskQueue, readKioskQueue, type KioskQueuedAction } from '../../lib/kioskOfflineQueue'
import { toast } from '../../lib/feedback'
import { navigatePlaanPath } from '../../lib/navigate'
import type { ProductionOrder } from '../../types/manufacturing'
import type { DispatchOrder } from '../../types/dispatch'

export function ShopFloorKioskPage() {
  const { user, organization } = useAuth()
  const [scanInput, setScanInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [queue, setQueue] = useState<KioskQueuedAction[]>(() => readKioskQueue())
  const [activeOrder, setActiveOrder] = useState<ProductionOrder | null>(null)
  const [activeDispatch, setActiveDispatch] = useState<DispatchOrder | null>(null)
  const [scrapByOp, setScrapByOp] = useState<Record<number, string>>({})
  const [cameraActive, setCameraActive] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const scanInputRef = useRef<HTMLInputElement | null>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const cameraRafRef = useRef<number | null>(null)

  const stopCameraScan = useCallback(() => {
    if (cameraRafRef.current !== null) {
      cancelAnimationFrame(cameraRafRef.current)
      cameraRafRef.current = null
    }
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop())
      cameraStreamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => stopCameraScan, [stopCameraScan])

  const handleSyncQueue = useCallback(async () => {
    if (readKioskQueue().length === 0) return
    const res = await flushKioskQueue()
    setQueue(res.remaining)
    if (res.synced > 0) toast.success(`Synced ${res.synced} queued shop-floor action(s)`)
  }, [])

  useEffect(() => {
    const onOnline = () => {
      setOnline(true)
      void handleSyncQueue()
    }
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [handleSyncQueue])

  const resolveScan = async (raw: string) => {
    const code = raw.trim()
    if (!code) return
    setLoading(true)
    setError(null)
    setActiveOrder(null)
    setActiveDispatch(null)

    try {
      // Formats: PLAAN:MO:<orderNumber>:<id>, PLAAN:OP:<orderId>:<opId>, DISP-..., or MO-...
      if (code.startsWith('PLAAN:MO:')) {
        const parts = code.split(':')
        const id = Number(parts[3])
        if (!Number.isNaN(id)) {
          setActiveOrder(await manufacturingService.getProductionOrderById(id))
          return
        }
      }
      if (code.startsWith('PLAAN:OP:')) {
        const parts = code.split(':')
        const orderId = Number(parts[2])
        if (!Number.isNaN(orderId)) {
          setActiveOrder(await manufacturingService.getProductionOrderById(orderId))
          return
        }
      }
      if (code.toUpperCase().startsWith('DISP') || code.toUpperCase().startsWith('DO-')) {
        const page = await dispatchService.getDispatchOrders({ search: code, size: 5 })
        const match = page.content.find((d) => d.dispatchNumber.toUpperCase() === code.toUpperCase()) ?? page.content[0]
        if (!match) throw new Error(`No dispatch order found matching "${code}"`)
        setActiveDispatch(match)
        return
      }
      const page = await manufacturingService.getProductionOrders({ search: code, size: 5 })
      const match = page.content.find((o) => o.orderNumber.toUpperCase() === code.toUpperCase()) ?? page.content[0]
      if (!match) throw new Error(`No production order or dispatch found matching "${code}"`)
      setActiveOrder(await manufacturingService.getProductionOrderById(match.id))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Scan lookup failed')
    } finally {
      setLoading(false)
      setScanInput('')
      scanInputRef.current?.focus()
    }
  }

  const runOpAction = async (type: 'START_OP' | 'PAUSE_OP' | 'COMPLETE_OP', opId: number) => {
    if (!activeOrder) return
    const scrapQty = Number(scrapByOp[opId] || 0)
    setError(null)
    if (!navigator.onLine) {
      setQueue(enqueueKioskAction({ type, orderId: activeOrder.id, opId, scrapQty }))
      toast.info('Offline — action queued for automatic sync')
      return
    }
    setLoading(true)
    try {
      let updated: ProductionOrder
      if (type === 'START_OP') {
        updated = await manufacturingService.startProductionOrderOperation(activeOrder.id, opId)
      } else if (type === 'PAUSE_OP') {
        updated = await manufacturingService.pauseProductionOrderOperation(activeOrder.id, opId)
      } else {
        updated = await manufacturingService.completeProductionOrderOperation(activeOrder.id, opId, {
          scrapQty: scrapQty > 0 ? scrapQty : undefined,
        })
      }
      setActiveOrder(updated)
      toast.success('Operation updated')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Operation action failed')
    } finally {
      setLoading(false)
    }
  }

  const handlePostDispatch = async () => {
    if (!activeDispatch) return
    setError(null)
    if (!navigator.onLine) {
      setQueue(enqueueKioskAction({ type: 'POST_DISPATCH', dispatchId: activeDispatch.id }))
      toast.info('Offline — dispatch pick/pack queued for automatic sync')
      return
    }
    setLoading(true)
    try {
      const updated = await dispatchService.postDispatchOrder(activeDispatch.id)
      setActiveDispatch(updated)
      toast.success(`Dispatch ${updated.dispatchNumber} posted`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to post dispatch')
    } finally {
      setLoading(false)
    }
  }

  const startCameraScan = async () => {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera BarcodeDetector is not supported in this browser. Use a USB/Bluetooth scanner or type the code.')
      return
    }
    stopCameraScan()
    setCameraActive(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      cameraStreamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      const DetectorCtor = (window as unknown as { BarcodeDetector: new () => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector
      const detector = new DetectorCtor()
      const poll = async () => {
        if (!videoRef.current || !cameraStreamRef.current) return
        const codes = await detector.detect(videoRef.current)
        if (codes.length > 0 && codes[0].rawValue) {
          stopCameraScan()
          void resolveScan(codes[0].rawValue)
          return
        }
        cameraRafRef.current = requestAnimationFrame(() => void poll())
      }
      void poll()
    } catch {
      stopCameraScan()
      setError('Unable to access camera. Check browser permissions.')
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink animate-workspace-enter">
      <header className="border-b border-hairline bg-surface-0 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigatePlaanPath('/')}
            >
              <ArrowLeft className="h-4 w-4" />
              ERP
            </Button>
            <MandrenMark className="h-4 sm:h-5" />
            <div className="min-w-0">
              <h1 className="text-[15px] font-medium text-ink">Shop-Floor Kiosk</h1>
              <p className="truncate text-[12px] text-ink-subtle">
                {[organization?.name, user?.email].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={online ? 'success' : 'warning'} size="sm">
              {online ? <Wifi className="mr-1 h-3 w-3" /> : <WifiOff className="mr-1 h-3 w-3" />}
              {online ? 'Online' : 'Offline'}
            </Badge>
            {queue.length > 0 && (
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleSyncQueue()}>
                <RefreshCw className="h-3.5 w-3.5" />
                Sync ({queue.length})
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void resolveScan(scanInput)
          }}
          className="rounded-lg border border-hairline bg-surface-0 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[220px]">
              <Input
                ref={scanInputRef}
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan MO Traveler, Operation, or Dispatch barcode..."
                autoFocus
                className="min-h-[44px] text-[15px]"
              />
            </div>
            <Button type="submit" variant="primary" disabled={loading || !scanInput.trim()} className="min-h-[44px] px-5">
              <ScanBarcode className="h-4 w-4" />
              Lookup
            </Button>
            <Button type="button" variant="secondary" onClick={() => void startCameraScan()} className="min-h-[44px] px-4">
              <Camera className="h-4 w-4" />
              Camera
            </Button>
          </div>
          {cameraActive && (
            <video ref={videoRef} className="w-full max-h-64 rounded-md border border-hairline bg-black object-cover" />
          )}
        </form>

        {error && <Alert variant="destructive">{error}</Alert>}

        {activeOrder && (
          <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] font-medium text-ink tabular-nums">{activeOrder.orderNumber}</h2>
                  <Badge variant="neutral" size="sm">{activeOrder.status}</Badge>
                </div>
                <p className="text-[13px] text-ink-subtle">
                  {activeOrder.productName} · Qty {activeOrder.productionQuantity} {activeOrder.unitOfMeasure}
                </p>
              </div>
            </div>

            <div className="divide-y divide-hairline/60 border-t border-hairline/60">
              {(activeOrder.operations ?? []).length === 0 ? (
                <p className="py-4 text-[13px] text-ink-subtle">No routing operations on this production order.</p>
              ) : (
                (activeOrder.operations ?? []).map((op) => (
                  <div key={op.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] text-ink-subtle">#{op.sequenceNo}</span>
                        <span className="text-[14px] font-medium text-ink">{op.operationName}</span>
                        <Badge variant={op.status === 'COMPLETED' ? 'success' : op.status === 'IN_PROGRESS' ? 'warning' : 'neutral'} size="sm">
                          {op.status}
                        </Badge>
                      </div>
                      <p className="text-[12px] text-ink-subtle">{op.workCenterName || 'Work center'}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {op.status !== 'COMPLETED' && op.status !== 'IN_PROGRESS' && (
                        <Button
                          type="button"
                          variant="primary"
                          disabled={loading}
                          onClick={() => void runOpAction('START_OP', op.id)}
                          className="min-h-[44px] px-4"
                        >
                          <Play className="h-4 w-4" />
                          Start
                        </Button>
                      )}
                      {op.status === 'IN_PROGRESS' && (
                        <>
                          <Input
                            type="number"
                            min="0"
                            step="1"
                            placeholder="Scrap"
                            value={scrapByOp[op.id] ?? ''}
                            onChange={(e) => setScrapByOp((prev) => ({ ...prev, [op.id]: e.target.value }))}
                            className="w-24 min-h-[44px]"
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={loading}
                            onClick={() => void runOpAction('PAUSE_OP', op.id)}
                            className="min-h-[44px] px-4"
                          >
                            <Pause className="h-4 w-4" />
                            Pause
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            disabled={loading}
                            onClick={() => void runOpAction('COMPLETE_OP', op.id)}
                            className="min-h-[44px] px-4"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Complete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeDispatch && (
          <div className="rounded-lg border border-hairline bg-surface-0 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] font-medium text-ink tabular-nums">{activeDispatch.dispatchNumber}</h2>
                  <Badge variant={activeDispatch.status === 'POSTED' ? 'success' : 'neutral'} size="sm">
                    {activeDispatch.status}
                  </Badge>
                </div>
                <p className="text-[13px] text-ink-subtle">
                  {activeDispatch.customerName} · {activeDispatch.itemsCount} line(s) · {activeDispatch.dispatchWarehouseName}
                </p>
              </div>
              {activeDispatch.status === 'DRAFT' && (
                <Button
                  type="button"
                  variant="primary"
                  disabled={loading}
                  onClick={() => void handlePostDispatch()}
                  className="min-h-[44px] px-5"
                >
                  <Truck className="h-4 w-4" />
                  Confirm Pick & Post Dispatch
                </Button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

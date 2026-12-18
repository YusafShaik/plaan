import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { Download, Eye, FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react'
import { Badge } from './Badge'
import { Button } from './Button'
import { Input } from './Input'
import { Modal, ModalHeader } from './Modal'
import { toast } from '../../lib/feedback'
import { formatShortDate } from '../../lib/format'
import { documentService } from '../../services/documentService'
import type { DocumentAttachment, DocumentEntityType } from '../../types/documents'

export interface DocumentAttachmentsPanelProps {
  entityType: DocumentEntityType
  entityId: number
  title?: string
  drawingMode?: boolean
  readOnly?: boolean
  /** Optional combined fetcher (used on MO Traveler to show Item + BOM + Routing + MO drawings). */
  customFetch?: () => Promise<DocumentAttachment[]>
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function isPreviewable(contentType: string, fileName: string): 'pdf' | 'image' | null {
  const lowerType = contentType.toLowerCase()
  const lowerName = fileName.toLowerCase()
  if (lowerType.includes('pdf') || lowerName.endsWith('.pdf')) return 'pdf'
  if (
    lowerType.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp)$/i.test(lowerName)
  ) {
    return 'image'
  }
  return null
}

export function DocumentAttachmentsPanel({
  entityType,
  entityId,
  title = 'Attachments & drawings',
  drawingMode = false,
  readOnly = false,
  customFetch,
}: DocumentAttachmentsPanelProps) {
  const [docs, setDocs] = useState<DocumentAttachment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [drawingNumber, setDrawingNumber] = useState('')
  const [revision, setRevision] = useState('')
  const [previewDoc, setPreviewDoc] = useState<DocumentAttachment | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    if (!entityId) return
    setIsLoading(true)
    const req = customFetch ? customFetch() : documentService.list(entityType, entityId)
    req
      .then((res) => setDocs(res))
      .catch((err: unknown) => {
        console.error(err)
      })
      .finally(() => setIsLoading(false))
  }, [entityType, entityId, customFetch])

  useEffect(() => {
    load()
  }, [load])

  const uploadFile = async (file: File) => {
    setIsUploading(true)
    try {
      await documentService.upload(entityType, entityId, file, {
        drawingNumber: drawingNumber || undefined,
        revision: revision || undefined,
      })
      toast.success(`Uploaded ${file.name}`)
      setRevision('')
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setIsUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    if (readOnly || isUploading) return
    const file = e.dataTransfer.files?.[0]
    if (file) void uploadFile(file)
  }

  const handleDelete = async (doc: DocumentAttachment) => {
    try {
      await documentService.delete(doc.id)
      toast.success(`Deleted ${doc.fileName}`)
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete document')
    }
  }

  const handleOpenPreview = async (doc: DocumentAttachment) => {
    try {
      const presigned = await documentService.presignDownload(doc.id, true)
      setPreviewDoc({ ...doc, previewUrl: presigned.url })
    } catch {
      setPreviewDoc(doc)
    }
  }

  const handleDownload = async (doc: DocumentAttachment) => {
    try {
      const presigned = await documentService.presignDownload(doc.id, false)
      window.open(presigned.url, '_blank', 'noopener,noreferrer')
    } catch {
      window.open(doc.downloadUrl, '_blank', 'noopener,noreferrer')
    }
  }

  const previewKind = previewDoc ? isPreviewable(previewDoc.contentType, previewDoc.fileName) : null

  return (
    <section className="space-y-2.5 pt-3 border-t border-hairline/60">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Paperclip className="h-3.5 w-3.5 text-ink-tertiary" />
          <h3 className="text-[12.5px] font-medium text-ink-subtle">
            {title} ({docs.length})
          </h3>
        </div>
        {!readOnly && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={isUploading}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload file
          </Button>
        )}
      </div>

      {!readOnly && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-lg border border-dashed px-3 py-2.5 transition-colors ${
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-hairline bg-surface-1/60 hover:bg-surface-2/50'
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.step,.stp,.dxf,.dwg,.xlsx,.csv"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void uploadFile(f)
            }}
          />
          {drawingMode && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <Input
                dense
                value={drawingNumber}
                onChange={(e) => setDrawingNumber(e.target.value)}
                placeholder="Drawing # (optional, e.g. DRW-101)"
                disabled={isUploading}
              />
              <Input
                dense
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
                placeholder="Revision (auto: Rev A, B...)"
                disabled={isUploading}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full text-center text-[12px] text-ink-tertiary hover:text-ink cursor-pointer"
          >
            Drop PDF, PNG/JPG, STEP, DXF, DWG, XLSX or CSV here, or click to upload
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="text-xs text-ink-tertiary py-2">Loading documents...</p>
      ) : docs.length === 0 ? (
        <p className="text-xs text-ink-tertiary py-1">No files attached yet.</p>
      ) : (
        <div className="divide-y divide-hairline/60 border-y border-hairline/60">
          {docs.map((doc) => {
            const kind = isPreviewable(doc.contentType, doc.fileName)
            return (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 py-2 text-[12.5px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {kind === 'image' ? (
                    <ImageIcon className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-ink-subtle shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-ink truncate">{doc.fileName}</span>
                      <Badge variant={doc.latest ? 'success' : 'neutral'} size="sm">
                        {doc.revision}
                      </Badge>
                      {doc.entityType !== entityType && (
                        <Badge variant="neutral" size="sm">
                          {doc.entityType}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-tertiary tabular-nums">
                      {formatBytes(doc.sizeBytes)} · {doc.storageProvider} · {formatShortDate(doc.createdAt)}
                      {doc.drawingNumber && doc.drawingNumber !== doc.fileName ? ` · ${doc.drawingNumber}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {kind && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleOpenPreview(doc)}
                      title="Inline preview"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleDownload(doc)}
                    title="Download"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  {!readOnly && doc.entityType === entityType && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleDelete(doc)}
                      title="Delete"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        className="!max-w-[760px]"
      >
        <div className="space-y-3">
          <ModalHeader
            title={previewDoc?.fileName || 'Document preview'}
            subtitle={previewDoc ? `${previewDoc.revision} · ${formatBytes(previewDoc.sizeBytes)}` : undefined}
            onClose={() => setPreviewDoc(null)}
          />
          {previewDoc && previewKind === 'pdf' && (
            <iframe
              src={previewDoc.previewUrl}
              title={previewDoc.fileName}
              className="w-full h-[70vh] rounded-md border border-hairline bg-surface-1"
            />
          )}
          {previewDoc && previewKind === 'image' && (
            <div className="flex justify-center bg-surface-2/40 rounded-md p-3">
              <img
                src={previewDoc.previewUrl}
                alt={previewDoc.fileName}
                className="max-h-[70vh] object-contain rounded"
              />
            </div>
          )}
        </div>
      </Modal>
    </section>
  )
}

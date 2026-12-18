import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowUpRight, Send, Sparkles } from 'lucide-react'
import { Drawer, DrawerCloseButton } from '../ui/Drawer'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Input } from '../ui/Input'
import { Alert } from '../ui/Alert'
import { apiClient } from '../../lib/api'
import { navigatePlaan } from '../../lib/navigate'

interface CitedRecord {
  type: string
  reference: string
  metric: string
  detail: string
  navTab: string
}

interface CopilotAnswer {
  question: string
  summary: string
  citations: CitedRecord[]
}

interface AnomalyAlert {
  id: string
  category: string
  severity: string
  title: string
  detail: string
  reference: string
  navTab: string
}

const QUICK_PROMPTS = [
  'Show overdue supplier deliveries',
  'Which production orders have high scrap?',
  'List unpaid sales invoices',
]

export function AiCopilotDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answer, setAnswer] = useState<CopilotAnswer | null>(null)
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>([])

  useEffect(() => {
    if (!isOpen) return
    apiClient<AnomalyAlert[]>('/dashboard/copilot/anomalies')
      .then(setAnomalies)
      .catch(() => {})
  }, [isOpen])

  const ask = async (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    try {
      const res = await apiClient<CopilotAnswer>('/dashboard/copilot/query', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      })
      setAnswer(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Copilot query failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} width="lg">
      <div className="space-y-6 pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-ink-subtle" />
            <span className="text-[13px] font-medium text-ink">AI Planning Copilot</span>
          </div>
          <DrawerCloseButton onClick={onClose} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask(question)
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about MOs, scrap, supplier delays, or receivables..."
            className="flex-1"
          />
          <Button type="submit" variant="primary" size="sm" disabled={loading || !question.trim()}>
            <Send className="h-3.5 w-3.5" />
            Ask
          </Button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((p) => (
            <Button
              key={p}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuestion(p)
                void ask(p)
              }}
            >
              {p}
            </Button>
          ))}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        {answer && (
          <div className="rounded-lg border border-hairline bg-surface-0 p-4 space-y-3">
            <p className="text-[13px] font-medium text-ink">{answer.summary}</p>
            {answer.citations.length > 0 && (
              <div className="divide-y divide-hairline/60 border-t border-hairline/60">
                {answer.citations.map((c, idx) => (
                  <div key={`${c.reference}-${idx}`} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12px] text-ink">{c.reference}</span>
                        <Badge variant="neutral" size="sm">{c.metric}</Badge>
                      </div>
                      <p className="text-[12px] text-ink-subtle">{c.detail}</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        navigatePlaan({ tab: c.navTab })
                        onClose()
                      }}
                    >
                      Open <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-ink-tertiary">
              Proactive Exceptions ({anomalies.length})
            </h3>
          </div>
          {anomalies.length === 0 ? (
            <p className="text-[13px] text-ink-subtle">No active margin, scrap, or lead-time anomalies.</p>
          ) : (
            <div className="divide-y divide-hairline/60 rounded-lg border border-hairline bg-surface-0">
              {anomalies.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 p-3 text-[13px]">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-3.5 w-3.5 text-ink-subtle" />
                      <span className="font-medium text-ink">{a.title}</span>
                      <Badge variant={a.severity === 'HIGH' ? 'destructive' : 'warning'} size="sm">
                        {a.severity}
                      </Badge>
                    </div>
                    <p className="text-[12px] text-ink-subtle">{a.detail}</p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigatePlaan({ tab: a.navTab })
                      onClose()
                    }}
                  >
                    Inspect
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}

import { useCallback, useEffect, useState } from 'react'

export function useReportQuery<T>(query: () => Promise<T>, fallbackError: string, delay = 0) {
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [result, setResult] = useState<{
    query: () => Promise<T>
    refreshVersion: number
    report: T | null
  }>()
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => setRefreshVersion((version) => version + 1), [])

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setError(null)
      let report: T | null = null
      try {
        report = await query()
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : fallbackError)
      }
      if (!cancelled) setResult({ query, refreshVersion, report })
    }, delay)
    return () => {
      clearTimeout(timer)
      cancelled = true
    }
  }, [query, refreshVersion, fallbackError, delay])

  return {
    report: result?.report ?? null,
    isLoading: result?.query !== query || result.refreshVersion !== refreshVersion,
    error,
    setError,
    load,
  }
}

export interface PlaanNavigateDetail {
  tab: string
  reportId?: string
  section?: string
  action?: 'create'
  filter?: Record<string, string>
  openId?: number
  preselect?: Record<string, string | number>
}

const NAV_INTENT_KEY = 'plaan_nav_intent'

export function navigatePlaanPath(path: string) {
  window.history.pushState(null, '', path)
  window.dispatchEvent(new Event('plaan_pathchange'))
}

/** Cross-module navigation used by Dashboard, CommandPalette, and reports. */
export function navigatePlaan(detail: PlaanNavigateDetail) {
  if (detail.action || detail.filter || detail.openId || detail.preselect) {
    sessionStorage.setItem(NAV_INTENT_KEY, JSON.stringify(detail))
  }
  window.dispatchEvent(new CustomEvent<PlaanNavigateDetail>('plaan_navigate', { detail }))
}

/** Read and consume a pending navigation intent for a given module tab. */
export function consumeNavIntent(tab: string): PlaanNavigateDetail | null {
  try {
    const raw = sessionStorage.getItem(NAV_INTENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlaanNavigateDetail
    if (parsed.tab !== tab) return null
    sessionStorage.removeItem(NAV_INTENT_KEY)
    return parsed
  } catch {
    return null
  }
}

/**
 * Subscribe to in-page `plaan_navigate` events targeting `tab` so an already-mounted
 * module switches section, applies filters, or opens modals immediately.
 */
export function onNavIntent(
  tab: string,
  handler: (detail: PlaanNavigateDetail) => void
): () => void {
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<PlaanNavigateDetail>).detail
    if (!detail || detail.tab !== tab) return
    consumeNavIntent(tab)
    handler(detail)
  }
  window.addEventListener('plaan_navigate', listener)
  return () => window.removeEventListener('plaan_navigate', listener)
}

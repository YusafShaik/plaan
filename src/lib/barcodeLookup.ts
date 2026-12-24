import { masterDataService } from '../services/masterDataService'
import type { Item } from '../types/masterData'

function matchNumericSuffix(itemCode: string | undefined, targetNum: number): boolean {
  if (!itemCode) return false
  const m = itemCode.trim().match(/(\d+)$/)
  if (!m) return false
  return Number(m[1]) === targetNum
}

function isValidItem(candidate: unknown): candidate is Item {
  return (
    Boolean(candidate) &&
    typeof candidate === 'object' &&
    typeof (candidate as Item).id === 'number' &&
    typeof (candidate as Item).itemCode === 'string'
  )
}

function findInList(items: Item[], rawCode: string): Item | null {
  const code = rawCode.trim().toLowerCase()
  if (!code) return null

  const validItems = items.filter(isValidItem)
  const exact =
    validItems.find((it) => it.barcode?.toLowerCase() === code) ||
    validItems.find((it) => it.itemCode.toLowerCase() === code)
  if (exact) return exact

  if (/^\d+$/.test(code)) {
    const targetNum = Number(code)
    const numericMatches = validItems.filter((it) => matchNumericSuffix(it.itemCode, targetNum))
    if (numericMatches.length > 0) {
      return (
        numericMatches.find((it) => it.itemCode.toUpperCase().startsWith('ITM-')) ||
        numericMatches[0]
      )
    }
  }

  return null
}

/**
 * Match barcode, itemCode, or simple numeric shortcut (e.g. "4" -> "ITM-004")
 * against local list first, then query the backend lookup endpoint.
 */
export async function findItemByBarcode(
  rawCode: string,
  localItems: Item[] = [],
  options: { activeOnly?: boolean } = {}
): Promise<Item | null> {
  const trimmed = rawCode.trim()
  if (!trimmed) return null

  const local = findInList(localItems, trimmed)
  if (local) return local

  try {
    const found = await masterDataService.lookupItemByCode(trimmed, Boolean(options.activeOnly))
    if (isValidItem(found)) return found
  } catch {
    // Fallback to search query if /lookup is unavailable
  }

  const page = await masterDataService.getItems({
    search: trimmed,
    active: options.activeOnly ? true : undefined,
    size: 25,
  })
  return findInList(page.content, trimmed)
}

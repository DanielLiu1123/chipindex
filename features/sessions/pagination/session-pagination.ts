export const DEFAULT_SESSION_PAGE_SIZE = 10
export const MAX_SESSION_PAGE_SIZE = 100
export type SessionPaginationItem = number | 'ellipsis'

export function getSessionPaginationItems(currentPage: number, totalPages: number, interiorPageCount: 3 | 5 = 5): SessionPaginationItem[] {
  if (totalPages <= interiorPageCount + 2) return Array.from({ length: totalPages }, (_, index) => index + 1)

  // Keep interior pages centered on the current page, clamping at either end.
  const start = Math.max(2, Math.min(currentPage - Math.floor(interiorPageCount / 2), totalPages - interiorPageCount))
  const end = start + interiorPageCount - 1
  return [
    1,
    ...(start > 2 ? ['ellipsis' as const] : []),
    ...Array.from({ length: interiorPageCount }, (_, index) => start + index),
    ...(end < totalPages - 1 ? ['ellipsis' as const] : []),
    totalPages,
  ]
}

export interface SessionPageQuery {
  page?: string | string[]
  page_size?: string | string[]
}

function pageNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function readSessionPageQuery(query: SessionPageQuery) {
  const { page = '1', page_size = String(DEFAULT_SESSION_PAGE_SIZE) } = query
  const rawPage = Array.isArray(page) ? page[0] : page
  const rawSize = Array.isArray(page_size) ? page_size[0] : page_size
  return {
    requestedPage: pageNumber(rawPage, 1),
    requestedPageSize: Math.min(pageNumber(rawSize, DEFAULT_SESSION_PAGE_SIZE), MAX_SESSION_PAGE_SIZE),
    // Compare against the actual page after the data source clamps out-of-range requests.
    isCanonical: (actualPage: number, actualSize: number) =>
      rawPage === String(actualPage) && rawSize === String(actualSize),
  }
}

export function sessionPageHref(basePath: string, page: number, pageSize: number): string {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('page_size', String(pageSize))
  return `${basePath}?${params.toString()}`
}

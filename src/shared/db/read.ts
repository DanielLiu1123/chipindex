const RESULT_PAGE_SIZE = 1000

export function throwIfQueryError(error: unknown): void {
  if (error) throw error
}

export async function fetchAllResultRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error?: unknown }>,
): Promise<T[]> {
  const rows: T[] = []

  while (true) {
    const from = rows.length
    const { data, error } = await fetchPage(from, from + RESULT_PAGE_SIZE - 1)
    if (error) throw error

    const page = data ?? []
    rows.push(...page)
    if (page.length < RESULT_PAGE_SIZE) return rows
  }
}

import { GENERIC_ERROR_MESSAGE } from '@/shared/errors/error-message'

export class ApiClientError extends Error {
  status: number
  payload: Record<string, unknown>

  constructor(status: number, payload: Record<string, unknown>) {
    super(status === 0 ? (typeof payload.error === 'string' ? payload.error : 'Unable to connect. Please try again.')
      : status >= 500 ? GENERIC_ERROR_MESSAGE
      : status === 401 ? (payload.code === 'invalid_credentials' ? 'Wrong password.' : 'Please sign in again.')
      : typeof payload.error === 'string' ? payload.error : GENERIC_ERROR_MESSAGE)
    this.status = status
    this.payload = payload
  }
}

export async function request<T = unknown>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      ...(signal && { signal }),
      ...(body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    })
  } catch {
    throw new ApiClientError(0, { error: 'Unable to connect. Please try again.' })
  }
  if (res.status === 204) return undefined as T
  let payload: unknown
  try { payload = await res.json() } catch {
    throw new ApiClientError(res.ok ? 502 : res.status, {})
  }
  if (!payload || typeof payload !== 'object') throw new ApiClientError(502, {})
  if (!res.ok) throw new ApiClientError(res.status, payload as Record<string, unknown>)
  return payload as T
}

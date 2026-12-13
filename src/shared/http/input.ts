import { DomainError } from '@/shared/errors/domain-error'

export type JsonObject = Record<string, unknown>

export function invalid(message: string): never {
  throw new DomainError('invalid_input', message)
}

export function object(value: unknown, field = 'body'): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${field} must be an object`)
  return value as JsonObject
}

export function string(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) invalid(`${field} must be a non-empty string`)
  return value
}

export async function readCommand<T>(request: Request, parse: (value: unknown) => T): Promise<T> {
  let value: unknown
  try {
    value = await request.json()
  } catch {
    invalid('Invalid JSON body')
  }
  return parse(value)
}

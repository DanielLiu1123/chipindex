import type { PasswordCommand } from './contracts'
import { object, string } from '@/shared/http/input'

export function parsePasswordCommand(value: unknown): PasswordCommand {
  const body = object(value)
  return { password: string(body.password, 'password') }
}

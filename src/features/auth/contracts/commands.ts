import { object, string } from '@/shared/http/input'

export interface PasswordCommand {
  password: string
}

export function parsePasswordCommand(value: unknown): PasswordCommand {
  const body = object(value)
  return { password: string(body.password, 'password') }
}

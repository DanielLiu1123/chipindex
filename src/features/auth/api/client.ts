import type { PasswordCommand } from '@/features/auth/contracts/commands'
import { request } from '@/shared/http/request'

export const login = (password: string) =>
  request<{ ok: true }>('POST', '/api/auth', { password } satisfies PasswordCommand)

export const logout = () => request<{ ok: true }>('DELETE', '/api/auth')

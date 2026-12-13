import { object, string } from '@/shared/http/input'

export interface NameCommand {
  name: string
}

export interface PlayerIdCommand {
  player_id: string
}

export function parseNameCommand(value: unknown): NameCommand {
  const body = object(value)
  return { name: string(body.name, 'name') }
}

export function parsePlayerIdCommand(value: unknown): PlayerIdCommand {
  const body = object(value)
  return { player_id: string(body.player_id, 'player_id') }
}

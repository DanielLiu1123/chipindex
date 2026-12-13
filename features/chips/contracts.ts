export interface BatchBuyInCommand {
  entries: Array<{ id: string; player_id: string }>
  amount: number
}

import { test as base, expect, type APIResponse, type Page } from '@playwright/test'
import type { Group, Player } from '@/features/groups/domain/types'

export { expect }
export function password() {
  const value = process.env.SHARED_PASSWORD
  if (!value) throw new Error('Set SHARED_PASSWORD for the test deployment')
  return value
}

// Each test owns a new group. The run identifier also scopes cleanup on shared Preview databases.
export function testName() {
  return `zz-e2e-${process.env.E2E_RUN_ID || 'local'}-${crypto.randomUUID().slice(0, 8)}`
}

export async function readJson(request: Promise<APIResponse>, status = 200) {
  const response = await request
  expect(response.status(), response.url()).toBe(status)
  return response.json()
}

interface Game {
  path: string
  api: string
  players: Player[]
}

export const test = base.extend<{ game: Game }>({
  game: async ({ page }, use) => {
    const api = page.request
    await expect(await api.post('/api/auth', { data: { password: password() } })).toBeOK()
    const name = testName()
    const { id }: Group = await readJson(api.post('/api/groups', { data: { name } }), 201)
    const path = '/groups/' + id
    const players: Player[] = []
    for (const suffix of ['A', 'B', 'C']) {
      const data = { name: name + suffix }
      const { player } = await readJson(api.post('/api' + path + '/players', { data }), 201)
      players.push(player)
    }
    await use({ path, api: '/api' + path, players })
  },
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

export async function visit(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: 'networkidle' })
  expect(response?.status()).toBe(200)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
}

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export async function selectPlayers(page: Page, players: Player[], action = '+ PLAYER') {
  await button(page, action).click()
  const dialog = page.getByRole('dialog')
  for (const player of players) {
    await dialog.getByRole('checkbox', { name: player.name, exact: true }).click()
  }
  await dialog.locator('button[type=submit]').click()
  await expect(dialog).toBeHidden()
}

export function opening(players: Player[]) {
  return {
    status: 'OPEN', request_id: crypto.randomUUID(), exchange_rate: 40,
    date: '2026-12-13', description: 'E2E',
    players: players.map(player => ({ player_id: player.id, initial_buyin: 2000 })),
  }
}

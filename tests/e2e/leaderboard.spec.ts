import { test, expect, button, visit, selectPlayers } from './fixtures'

test.use({ viewport: { width: 390, height: 844 } })

test('imports history, switches to the chart and opens a player on mobile', async ({ page, game }) => {
  const [a, b] = game.players
  const list = game.path + '/sessions'
  await visit(page, list + '/import')
  await selectPlayers(page, [a, b])
  await page.getByLabel('net chips for ' + a.name).fill('500')
  await page.getByLabel('net chips for ' + b.name).fill('-500')
  await button(page, 'IMPORT').click()
  await expect(page.getByLabel('New session')).toBeVisible()

  const data = {
    status: 'SETTLED', date: '2026-01-01', description: 'Imported', exchange_rate: 40,
    request_id: crypto.randomUUID(), entries: [{ player_id: a.id, chips: 100 }, { player_id: b.id, chips: -100 }],
  }
  const create = () => page.request.post(game.api + '/sessions', { data })
  const first = await create()
  expect(first.status()).toBe(201)
  expect((await (await create()).json()).id).toBe((await first.json()).id)
  const history = await (await page.request.get(game.api + '/leaderboard')).json()
  expect(history.sessions).toHaveLength(2)
  expect(history.standings[0]).toMatchObject({ player: { id: a.id }, total_chips: 600 })
  await visit(page, game.path)
  await page.getByRole('radio', { name: 'Chart', exact: true }).click()
  await expect(page.locator('.recharts-surface').first()).toBeVisible()
  for (const path of [list, game.path + '/players/' + a.id]) {
    await visit(page, path + '?page=99&page_size=1')
    await expect(page).toHaveURL(url => url.pathname === path && url.search === '?page=2&page_size=1')
  }
  await expect(page.getByText('SESSION HISTORY', { exact: true })).toBeVisible()
  await button(page, a.name).click()
  const editor = page.getByRole('textbox')
  await editor.fill(a.name + '-edited')
  await editor.press('Enter')
  await expect(button(page, a.name + '-edited')).toBeVisible()
  await page.reload()
  await expect(button(page, a.name + '-edited')).toBeVisible()
})

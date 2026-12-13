import { test, expect, readJson, button, visit, selectPlayers } from './fixtures'

test('starts a session, buys in, settles, edits and deletes a record', async ({ page, game }) => {
  const [a, b] = game.players
  const list = game.path + '/sessions'
  await visit(page, list + '/new')
  await selectPlayers(page, [a, b])
  await button(page, 'START').click()
  await expect(button(page, 'SETTLE')).toBeVisible()
  const path = new URL(page.url()).pathname
  const api = '/api' + path
  await selectPlayers(page, [a], '+ BUY IN')
  const history = page.getByLabel(a.name + ' buy-in history')
  await expect(history).toContainText('4,000')
  await page.reload({ waitUntil: 'networkidle' })
  await expect(history).toContainText('4,000')
  await button(page, '40 chips = 1 CNY').click()
  await page.getByRole('dialog').getByRole('spinbutton').fill('42')
  await button(page, 'SAVE').click()
  await expect(button(page, '42 chips = 1 CNY')).toBeVisible()
  await button(page, 'SETTLE').click()
  const final = (name: string) => page.getByLabel('final chips for ' + name)
  await final(a.name).fill('3500')
  await final(b.name).fill('2400')
  await button(page, 'CONFIRM').click()
  await expect(button(page, 'FORCE SETTLE →')).toBeVisible()
  await final(b.name).fill('2500')
  await button(page, 'CONFIRM').click()
  await page.getByLabel('Edit session').click()
  await final(a.name).fill('3400')
  await final(b.name).fill('2600')
  await button(page, 'SAVE CHANGES').click()
  await expect(page.getByLabel('Edit session')).toBeVisible()
  await button(page, 'EVENT LOG').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const read = async () => (await readJson(page.request.get(game.api + '/leaderboard'))).sessions
  expect((await read())[0].session_entries).toEqual(expect.arrayContaining([
    expect.objectContaining({ player_id: a.id, chips: -600 }),
    expect.objectContaining({ player_id: b.id, chips: 600 }),
  ]))
  expect((await page.request.delete(api)).status()).toBe(204)
  expect(await read()).toEqual([])
})

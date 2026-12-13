import { test, expect, readJson, button, testName, visit } from './fixtures'

test('creates a group, persists a rename and removes and restores membership', async ({ page, game }) => {
  await visit(page, '/groups/new')
  const name = testName()
  await page.getByPlaceholder('group name').fill(name)
  await button(page, 'CREATE GROUP').click()
  const field = page.locator('#group-name')
  await expect(field).toHaveValue(name)
  await field.fill(name + '-new')
  const saved = page.waitForResponse(r => r.request().method() === 'PATCH')
  await button(page, 'SAVE').click()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(field).toHaveValue(name + '-new')
  await visit(page, game.path + '/settings')
  const player = game.players[0]
  const details = await readJson(page.request.get(game.api))
  expect('/groups/' + details.id).toBe(game.path)
  const remove = button(page, 'Remove ' + player.name + ' from group')
  await remove.click()
  await button(page, 'REMOVE').click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(remove).toBeHidden()
  const path = game.api + '/group-players'
  const data = { player_id: player.id }
  expect((await page.request.post(path, { data })).status()).toBe(201)
  expect((await page.request.post(path, { data })).status()).toBe(409)
  const players = await readJson(page.request.get(game.api + '/players'))
  expect(players).toContainEqual(expect.objectContaining({ id: player.id }))
  await page.reload()
  await expect(remove).toBeVisible()
})

import { test, expect, opening } from './fixtures'

test('serializes retries, rolls back failed joins and rejects stale or frozen writes', async ({ page, game }) => {
  const [a, b] = game.players
  const sessions = game.api + '/sessions'
  const request = page.request
  const post = async (path: string, data: object, status = 201) => {
    const response = await request.post(path, { data })
    expect(response.status(), path).toBe(status)
    return response.json()
  }
  const start = opening([a])
  const [first, retry] = await Promise.all([post(sessions, start), post(sessions, start)])
  expect(first.id).toBe(retry.id)
  await post(sessions, { ...start, exchange_rate: 70 }, 409)
  const path = sessions + '/' + first.id
  const snapshot = async () => (await (await request.get(path)).json()).snapshot?.session
  const buy = { amount: 2000, entries: [{ player_id: a.id, id: crypto.randomUUID() }] }
  const batch = path + '/buyin/batch'
  const results = await Promise.all(Array.from({ length: 5 }, () => post(batch, buy)))
  for (const result of results) expect(result.snapshot.session.revision).toBe(1)
  expect((await snapshot()).participants[0].total_buyin).toBe(4000)
  const join = path + '/participant/batch'
  await post(join, { ...buy, entries: [{ ...buy.entries[0], player_id: b.id }] }, 409)
  expect((await snapshot()).participants).toHaveLength(1)
  const entry = { player_id: b.id, id: crypto.randomUUID() }
  await post(join, { ...buy, entries: [entry] })
  const cashout = path + '/participant/cashout'
  const data = { player_id: b.id }
  await post(cashout, { ...data, final_chips: 2000 }, 200)
  await post(batch, { ...buy, entries: [{ ...data, id: crypto.randomUUID() }] }, 409)
  expect((await request.delete(cashout, { data })).status()).toBe(204)
  expect((await request.delete(path + '/participant', { data })).status()).toBe(204)
  expect((await request.delete(path + '/buyin/' + buy.entries[0].id)).status()).toBe(204)
  expect((await snapshot()).revision).toBe(6)
  const settle = path + '/settle'
  const command = {
    expected_revision: 6, request_id: crypto.randomUUID(), force: true,
    finals: [{ player_id: a.id, final_chips: 2100 }],
  }
  await post(settle, { ...command, expected_revision: 0 }, 409)
  expect((await post(settle, { ...command, force: false }, 422)).diff).toBe(100)
  expect((await snapshot()).revision).toBe(6)
  const writes = await Promise.all([post(settle, command, 200), post(settle, command, 200)])
  expect(writes[0]).toEqual(writes[1])
  expect(writes[0].diff).toBe(100)
  await post(batch, { ...buy, entries: [{ player_id: a.id, id: crypto.randomUUID() }] }, 409)
})

test('supports single participant and buy-in routes and replays a rate change', async ({ page, game }) => {
  const [a, b] = game.players
  const create = await page.request.post(game.api + '/sessions', { data: opening([a]) })
  expect(create.status()).toBe(201)
  const path = game.api + '/sessions/' + (await create.json()).id
  const data = { player_id: b.id }
  expect((await page.request.post(path + '/participant', { data })).status()).toBe(201)
  const buy = (amount: number) => page.request.post(path + '/buyin', { data: { ...data, amount } })
  expect((await buy(1000)).status()).toBe(201)
  expect((await buy(-1)).status()).toBe(400)
  const change = { expected_revision: 2, request_id: crypto.randomUUID(), exchange_rate: 44 }
  const rate = () => page.request.put(path, { data: change })
  const first = await rate()
  expect(first.status()).toBe(200)
  expect(await (await rate()).json()).toEqual(await first.json())
  const stale = await page.request.put(path, { data: { ...change, request_id: crypto.randomUUID() } })
  expect(stale.status()).toBe(409)
  const snapshot = (await (await page.request.get(path)).json()).snapshot
  expect(snapshot.session).toMatchObject({ revision: 3, exchange_rate: 44 })
  expect(snapshot.session.participants).toContainEqual(expect.objectContaining({ player_id: b.id, total_buyin: 1000 }))
})

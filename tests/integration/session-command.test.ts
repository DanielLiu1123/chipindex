import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { startSession, importSession, updateSession, softDeleteSession } from '@/features/sessions/session-mutations'
import { settleSession, removeParticipant, cashOutParticipant, undoParticipantCashOut, revokeBuyin } from '@/features/sessions/live/live-session-mutations'
import { addBatchBuyin, addBatchParticipants, addBuyin, addParticipant } from '@/features/sessions/buy-ins/buy-in-mutations'
import { createPlayer } from '@/features/groups/group-mutations'
import { getPlayersWithActivity } from '@/features/groups/queries'
import { orderPlayersByRecentParticipation } from '@/features/groups/directory/player-activity'

// Exercise the actual migrations and application adapters. Replace only the HTTP transport.
const transport = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/shared/db/connection', () => ({ db: transport }))
const pg = new PGlite()
const uuid = () => crypto.randomUUID()
const group = uuid(), a = uuid(), b = uuid(), outsider = uuid()
const meta = { date: '2026-12-13', description: null, exchange_rate: 40 }
const players = [{ player_id: a, initial_buyin: 100 }]
const finals = [{ player_id: a, final_chips: 100 }]
const rows = async (sql: string) => (await pg.query(sql)).rows
const active = (table: string) => rows('select * from ' + table + ' where deleted_at is null')
const revision = async () => (await pg.query<{ revision: number }>('select revision from chipindex_versioned_snapshot')).rows[0].revision
const open = async () => (await startSession(group, meta, players)).id
const batch = (player_id = a) => ({ amount: 50, entries: [{ id: uuid(), player_id }] })

beforeAll(async () => {
  await pg.exec('create role anon; create role authenticated; alter default privileges in schema public grant select,insert,update on tables to anon, authenticated')
  for (const file of readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
  }
  await pg.exec(readFileSync('supabase/checks/session_reads.sql', 'utf8'))
  transport.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
    const params = Object.keys(args).map((key, i) => key + ' => $' + (i + 1))
    try {
      const { rows } = await pg.query<{ data: unknown }>('select ' + name + '(' + params.join(',') + ') as data',
        Object.values(args).map(value => value && typeof value === 'object' ? JSON.stringify(value) : value))
      return { data: rows[0].data, error: null }
    } catch (cause) {
      const error = cause as { code: string; message: string; detail: string }
      return { data: null, error: { ...error, message: error.message, details: error.detail } }
    }
  })
}, 30000)

beforeEach(async () => {
  await pg.exec(`reset role;
    truncate public."group",player,group_player,session cascade;
    insert into public."group"(id,name) values ('${group}','Test');
    insert into player(id,name) values ('${a}','A'),('${b}','B'),('${outsider}','C');
    insert into group_player(group_id,player_id) values ('${group}','${a}'),('${group}','${b}');
    set role anon;`)
})
afterAll(async () => { await pg.close() })

it('creates the player and membership together', async () => {
  const saved = await createPlayer('Alice', group)
  expect(saved.group_player.player_id).toBe(saved.player.id)
  await expect(createPlayer('unlinked', uuid())).rejects.toMatchObject({ code: 'not_found' })
  expect(await active('player')).toHaveLength(4)
})

it('rolls back the session and participants when the final insert fails', async () => {
  await expect(startSession(group, meta, [{ player_id: a, initial_buyin: 2147483648 }])).rejects.toThrow()
  expect(await active('session')).toHaveLength(0)
  expect(await active('session_participant')).toHaveLength(0)
})

it('replays creation and rejects reuse for a different command', async () => {
  const request = { ...meta, request_id: uuid() }
  const first = await startSession(group, request, players)
  expect(await startSession(group, request, players)).toEqual(first)
  await expect(startSession(group, { ...request, exchange_rate: 20 }, players)).rejects.toMatchObject({ code: 'conflict' })
  expect(await active('buy_in')).toHaveLength(1)
})

it('keeps imported nets and excludes only the live game from player activity', async () => {
  const s = await open()
  const request = { ...meta, request_id: uuid() }
  const entries = [{ player_id: a, chips: -2500 }, { player_id: b, chips: 2500 }]
  const saved = await importSession(group, request, entries)
  expect(await importSession(group, request, entries)).toEqual(saved)
  expect(await rows("select chips from chipindex_results where status='SETTLED' order by chips"))
    .toEqual([{ chips: -2500 }, { chips: 2500 }])
  const directory = await getPlayersWithActivity(group, s)
  expect(directory[0].recent_activity).toMatchObject({ latest_started_at: null, latest_import_date: meta.date })
  expect((await getPlayersWithActivity(group)).find(p => p.id === a)?.recent_activity?.latest_started_at).toBeTruthy()
})

it('aggregates activity past the API page limit and keeps new players first', async () => {
  await pg.exec(`with games as (insert into session(group_id,date,status)
    select '${group}',current_date-i,'SETTLED' from generate_series(0,1000) i returning id)
    insert into session_participant(session_id,player_id) select id,'${a}' from games`)
  const directory = orderPlayersByRecentParticipation(await getPlayersWithActivity(group))
  expect(directory.map(p => p.id)).toEqual([b, a])
  expect(directory[1].recent_activity?.latest_import_date).toBeTruthy()
})

it.each([addBatchBuyin, addBatchParticipants])('replays original batch IDs without advancing the revision', async record => {
  const s = await open(), cmd = batch()
  await record(group, s, cmd)
  await record(group, s, cmd)
  expect(await revision()).toBe(1)
  await expect(record(group, s, { ...cmd, amount: 20 })).rejects.toMatchObject({ code: 'conflict' })
  await settleSession(group, s, { finals: [{ player_id: a, final_chips: 150 }], force: false })
  await expect(record(group, s, cmd)).resolves.toEqual({ count: 1 })
  await expect(record(group, s, batch())).rejects.toMatchObject({ code: 'conflict' })
})

it('rolls back a new participant on collision with an existing buy-in', async () => {
  const s = await open(), cmd = batch(b)
  const [{ id }] = (await pg.query<{ id: string }>('select id from buy_in')).rows
  cmd.entries[0].id = id
  await expect(addBatchParticipants(group, s, cmd)).rejects.toMatchObject({ code: 'conflict' })
  expect(await active('session_participant')).toHaveLength(1)
  expect(await revision()).toBe(0)
})

it('rejects a missing player in a buy and a non-member in a join', async () => {
  const s = await open()
  await expect(addBatchBuyin(group, s, batch(b))).rejects.toMatchObject({ code: 'rule_violation' })
  const cmd = batch(b)
  cmd.entries.push({ player_id: outsider, id: uuid() })
  await expect(addBatchParticipants(group, s, cmd)).rejects.toMatchObject({ code: 'rule_violation' })
  expect(await active('session_participant')).toHaveLength(1)
})

it('restores a removed player without reviving old buy-ins or cash-outs', async () => {
  const s = await open()
  await cashOutParticipant(group, s, a, 100)
  await removeParticipant(group, s, a)
  expect(await active('buy_in')).toHaveLength(0)
  await addBatchParticipants(group, s, batch())
  expect(await active('session_participant')).toMatchObject([{ settled_at: null, final_chips: null }])
  expect(await active('buy_in')).toMatchObject([{ amount: 50 }])
})

it('retains legacy join and single buy-in behavior for former members', async () => {
  const s = await open()
  await addParticipant(group, s, b)
  expect(await active('buy_in')).toHaveLength(1)
  await pg.exec('update group_player set deleted_at=now()')
  await expect(addBuyin(group, s, b, 50)).resolves.toMatchObject({ amount: 50 })
  await expect(addParticipant(group, s, b)).rejects.toMatchObject({ code: 'rule_violation' })
  await expect(addBuyin(group, s, outsider, 50)).rejects.toMatchObject({ code: 'rule_violation' })
})

it('prevents writes to frozen players until undo', async () => {
  const s = await open(), cmd = batch()
  await addBatchBuyin(group, s, cmd)
  await cashOutParticipant(group, s, a, 150)
  await expect(cashOutParticipant(group, s, a, 151)).rejects.toMatchObject({ code: 'conflict' })
  await expect(addBatchBuyin(group, s, batch())).rejects.toMatchObject({ code: 'conflict' })
  await expect(revokeBuyin(group, s, cmd.entries[0].id)).rejects.toMatchObject({ code: 'conflict' })
  await expect(settleSession(group, s, { finals, force: true })).rejects.toMatchObject({ code: 'conflict' })
  await undoParticipantCashOut(group, s, a)
  await revokeBuyin(group, s, cmd.entries[0].id)
  expect(await active('buy_in')).toHaveLength(1)
})

it('includes frozen players and rejects stale settlement even when forced', async () => {
  const s = await open()
  await addParticipant(group, s, b)
  await cashOutParticipant(group, s, b, 0)
  const command = { finals, force: false, request_id: uuid(), expected_revision: 2 }
  await expect(settleSession(group, s, { ...command, expected_revision: 1, force: true })).rejects.toMatchObject({ code: 'conflict' })
  await expect(settleSession(group, s, command)).resolves.toEqual({ id: s, diff: 0 })
  await expect(settleSession(group, s, command)).resolves.toEqual({ id: s, diff: 0 })
})

it('uses the complete sum over 1001 buys and rolls back an unbalanced settlement', async () => {
  const s = await open()
  await pg.exec(`insert into buy_in(session_id,player_id,amount) select '${s}','${a}',1 from generate_series(1,1000)`)
  await expect(settleSession(group, s, { finals, force: false })).rejects.toMatchObject({
    code: 'unbalanced', details: { diff: -1000, total_buyin: 1100, total_final: 100 },
  })
  expect(await active('session_participant')).toMatchObject([{ settled_at: null }])
  await expect(settleSession(group, s, { finals, force: true })).resolves.toMatchObject({ diff: -1000 })
})

it('requires settlement for participant edits and guards metadata by group and revision', async () => {
  const s = await open()
  await expect(updateSession(group, s, { exchange_rate: 20, participants: [] })).rejects.toMatchObject({ code: 'conflict' })
  await expect(updateSession(uuid(), s, { exchange_rate: 20 })).rejects.toMatchObject({ code: 'not_found' })
  const rate = { exchange_rate: 20, expected_revision: 0, request_id: uuid() }
  const saved = await updateSession(group, s, rate)
  expect(await updateSession(group, s, rate)).toEqual(saved)
  expect(await revision()).toBe(1)
  await expect(updateSession(group, s, { exchange_rate: 10, expected_revision: 0 })).rejects.toMatchObject({ code: 'conflict' })
  await softDeleteSession(group, s)
  await expect(updateSession(group, s, { exchange_rate: 10 })).rejects.toMatchObject({ code: 'not_found' })
})

it('preserves event identity, rejects foreign or repeated IDs and soft deletes omitted rows', async () => {
  const s = await open()
  await addParticipant(group, s, b)
  await settleSession(group, s, { finals: [...finals, { player_id: b, final_chips: 0 }], force: false })
  const [old] = (await pg.query<{ id: string; created_at: string }>('select id,created_at::text from buy_in')).rows
  const save = (ids: string[]) => updateSession(group, s, {
    exchange_rate: 20, participants: [{ player_id: a, final_chips: 100,
      buy_ins: [...ids.map(id => ({ id, amount: 50 })), { amount: 100 - ids.length * 50 }] }],
  })
  await expect(save([uuid()])).rejects.toMatchObject({ code: 'conflict' })
  await expect(save([old.id, old.id.toUpperCase()])).rejects.toMatchObject({ code: 'invalid_input' })
  await save([old.id])
  expect((await pg.query('select id,created_at::text from buy_in where amount=50 and id=$1', [old.id])).rows).toEqual([old])
  expect(await active('session_participant')).toHaveLength(1)
  await save([])
  await expect(save([old.id])).rejects.toMatchObject({ code: 'conflict' })
  expect(await active('buy_in')).toHaveLength(1)
})

it('reports surplus chips and replays a forced settlement without another revision', async () => {
  const s = await open()
  const command = { request_id: uuid(), expected_revision: 0, finals: [{ player_id: a, final_chips: 101 }], force: false }
  await expect(settleSession(group, s, command)).rejects.toMatchObject({
    code: 'unbalanced', details: { diff: 1, total_buyin: 100, total_final: 101 },
  })
  const forced = { ...command, force: true }
  expect(await settleSession(group, s, forced)).toEqual({ id: s, diff: 1 })
  expect(await settleSession(group, s, forced)).toEqual({ id: s, diff: 1 })
  expect(await rows('select revision from session')).toEqual([{ revision: 1 }])
})

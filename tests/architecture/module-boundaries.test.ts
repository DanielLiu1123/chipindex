import { expect, it } from 'vitest'
import { inspect, modules, resolveLocal } from './graph'

// Production dependencies only. Integration tests intentionally compose multiple domains.
const dependencies: Record<string, string[]> = {
  shared: [],
  auth: [],
  chips: [],
  groups: ['chips'],
  sessions: ['auth', 'chips', 'groups'],
  leaderboard: ['chips', 'groups', 'sessions'],
  players: ['chips', 'groups', 'sessions'],
  navigation: ['auth', 'groups', 'sessions'],
}

function domain(path: string) {
  const [root, name] = path.split('/')
  return root === 'features' ? name : root
}

function violations(file: string, paths: string[]) {
  const owner = domain(file)
  const allowed = dependencies[owner]
  if (!allowed) throw new Error(`Undeclared domain for ${file}`)
  return paths.filter(path => {
    const local = resolveLocal(file, path)
    if (!local) return false
    const target = domain(local)
    return target !== owner && target !== 'shared' && !allowed.includes(target)
  })
}

it.each([
  "import type { Player } from './types'",
  "export * from './types'",
  "export { player } from './types'",
  "type P = import('./types').Player",
  "import model = require('./types')",
  "const model = require('./types')",
  "const load = () => import('./types')",
  'const load = () => import(`./types`)',
])('detects module references in %s', source => {
  const file = 'shared/ui/fixture.ts'
  expect(violations(file, inspect(file, source).paths)).toEqual([])
  for (const path of ['@/features/groups/domain/types', '../../features/groups/domain/types']) {
    expect(violations(file, inspect(file, source.replace('./types', path)).paths)).toEqual([path])
  }
})

it('keeps shared independent and feature imports within their declared boundaries', () => {
  const errors: string[] = []
  for (const [file, { paths }] of modules) {
    if (!/^(features|shared)\//.test(file)) continue
    for (const path of violations(file, paths)) errors.push(`${file} imports ${path}`)
  }
  expect(errors).toEqual([])
})

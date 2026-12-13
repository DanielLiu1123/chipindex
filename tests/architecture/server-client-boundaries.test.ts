import { isBuiltin } from 'node:module'
import { expect, it } from 'vitest'
import { edges, inspect, modules, resolveLocal } from './graph'

const domain = /^features\/.+\/domain\//
const browser = /^(features\/.+\/(api|components|forms|hooks)|shared\/(hooks|ui))\//
const requiresMarker = (file: string) => file.includes('/server/') || file === 'shared/db/connection.ts'
const serverImport = (path: string) =>
  isBuiltin(path) || path === 'server-only' || path === 'next/headers' || path === '@supabase/supabase-js'

function checkBoundaries(graph: typeof modules) {
  const errors: string[] = []
  const isBrowser = (file: string) => browser.test(file) || graph.get(file)!.client
  const isServer = (file: string) =>
    requiresMarker(file) || file.startsWith('shared/db/') || graph.get(file)!.serverOnly

  function walk(root: (file: string) => boolean, violation: (file: string) => string | undefined) {
    const visited = new Set<string>()
    function visit(file: string, chain: string[]) {
      if (visited.has(file)) return
      visited.add(file)
      const trace = [...chain, file]
      const reason = violation(file)
      if (reason) {
        errors.push(trace.join(' -> ') + ': ' + reason)
        return
      }
      for (const target of edges(file, graph)) visit(target, trace)
    }
    for (const file of graph.keys()) if (root(file)) visit(file, [])
  }

  walk(file => domain.test(file), file => {
    const { client, paths } = graph.get(file)!
    if (client) return 'client code in domain'
    return paths.find(path => {
      const target = resolveLocal(file, path)
      return !target || !(domain.test(target) || /^shared\/(utils|errors)\//.test(target))
    })
  })
  walk(isBrowser, file => isServer(file) ? 'server code in browser' : graph.get(file)!.paths.find(serverImport))
  walk(isServer, file => isBrowser(file) ? 'browser code on server' : undefined)
  return errors
}

it('marks database connections and server modules as server-only', () => {
  for (const [file, { serverOnly }] of modules) {
    if (requiresMarker(file)) expect(serverOnly, file).toBe(true)
  }
})

it.each([
  "if (false) require('server-only')",
  "const load = () => import('server-only')",
  "import type {} from 'server-only'",
])('rejects ineffective server-only markers in %s', source => {
  expect(inspect('fixture.ts', source).serverOnly).toBe(false)
})

it.each([
  ['features/chips/domain/value.ts', 'react'],
  ['features/chips/domain/value.ts', '@/shared/db/connection'],
  ['features/sessions/history/components/List.tsx', '@/shared/db/connection'],
  ['features/sessions/live/hooks/use-value.ts', 'next/headers'],
  ['features/groups/directory/domain/value.ts', 'react'],
  ['shared/ui/Label.tsx', 'node:fs'],
  ['shared/hooks/use-value.ts', 'fs'],
  ['shared/hooks/use-value.ts', '@/shared/db/connection'],
])('detects indirect imports from %s to %s', (root, dependency) => {
  const helper = 'shared/utils/helper.ts'
  const db = 'shared/db/connection.ts'
  const graph = new Map([
    [root, inspect(root, "import '@/shared/utils/helper'")],
    [helper, inspect(helper, `import '${dependency}'`)],
    [db, inspect(db, "import 'server-only'")],
  ])
  expect(checkBoundaries(graph)).toEqual([expect.stringContaining(root + ' -> ' + helper)])
})

it('keeps domains pure and separates browser and server dependencies transitively', () => {
  expect(checkBoundaries(modules)).toEqual([])
})

import { expect, it } from 'vitest'
import { edges, modules, resolveLocal } from './graph'

const server = (file: string) => file.includes('/server/') || file.startsWith('shared/db/')
const browser = (file: string) => modules.get(file)!.client ||
  /^features\/.*\/(api|components|forms|hooks)\//.test(file)

it('marks database connections and server modules as server-only', () => {
  for (const [file, { paths }] of modules) {
    if (file.includes('/server/') || file === 'shared/db/connection.ts') {
      expect(paths, file).toContain('server-only')
    }
  }
})

it('limits domain logic to other domain code and pure shared utilities', () => {
  for (const [file, { paths, client }] of modules) {
    if (!file.includes('/domain/')) continue
    expect(client, file).toBe(false)
    for (const path of paths) {
      const target = resolveLocal(file, path)
      expect(target, `${file} imports ${path}`).toMatch(/^(features\/[^/]+\/domain\/|shared\/(utils|errors)\/)/)
    }
  }
})

it('prevents indirect imports across client and server boundaries', () => {
  for (const root of modules.keys()) {
    if (!server(root) && !browser(root)) continue
    const visited = new Set<string>()
    const forbidden = server(root) ? browser : server
    function visit(file: string, chain: string[]) {
      if (visited.has(file)) return
      visited.add(file)
      const trace = [...chain, file]
      const { paths } = modules.get(file)!
      if (forbidden(file) || (browser(root) && paths.some(p =>
        p === 'server-only' || p === 'next/headers' || p.startsWith('node:') || p === '@supabase/supabase-js'
      ))) throw new Error(trace.join(' -> '))
      for (const target of edges(file)) visit(target, trace)
    }
    visit(root, [])
  }
})

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { parse } from '@babel/parser'
import { traverseFast, type Node } from '@babel/types'
import { expect, it } from 'vitest'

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
  const [root, name] = path.split(sep)
  return root === 'features' ? name : root
}

function moduleSpecifier(node: Node) {
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'ExportNamedDeclaration':
    case 'ImportExpression':
      return node.source
    case 'TSImportType':
      return node.argument
    case 'TSExternalModuleReference':
      return node.expression
    case 'CallExpression':
      if (node.callee.type === 'Identifier' && node.callee.name === 'require') return node.arguments[0]
  }
}

function imports(source: string, file: string) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: file.endsWith('.tsx') ? ['typescript', 'jsx'] : ['typescript'],
    createImportExpressions: true,
  })
  const paths: string[] = []
  traverseFast(ast, node => {
    const ref = moduleSpecifier(node)
    if (ref?.type === 'StringLiteral') paths.push(ref.value)
    if (ref?.type === 'TemplateLiteral' && ref.expressions.length === 0) {
      const value = ref.quasis[0].value.cooked
      if (value != null) paths.push(value)
    }
  })
  return paths
}

function violations(file: string, source: string) {
  const owner = domain(file)
  const allowed = dependencies[owner]
  if (!allowed) throw new Error(`Undeclared domain for ${file}`)
  return imports(source, file).filter(path => {
    if (!path.startsWith('.') && !path.startsWith('@/')) return false
    const target = domain(path.startsWith('@/') ? normalize(path.slice(2)) : join(dirname(file), path))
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
  const file = join('shared', 'ui', 'fixture.ts')
  expect(violations(file, source)).toEqual([])
  for (const path of ['@/features/groups/types', '../../features/groups/types']) {
    expect(violations(file, source.replace('./types', path))).toEqual([path])
  }
})

it('keeps shared independent and feature imports within their declared boundaries', () => {
  const errors: string[] = []
  for (const root of ['features', 'shared']) {
    for (const entry of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) continue
      const file = join(root, entry)
      for (const path of violations(file, readFileSync(file, 'utf8'))) {
        errors.push(`${file} imports ${path}`)
      }
    }
  }
  expect(errors).toEqual([])
})
